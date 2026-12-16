const { query, obtenerPool } = require("./db");

const BLOQUEO_INVENTARIO_PRODUCTOS = "autoservicio-victor:inventario-productos";
let esquemaAsegurado = false;
let promesaEsquema = null;

function ejecutarConsulta(cliente, texto, parametros = []) {
  return cliente ? cliente.query(texto, parametros) : query(texto, parametros);
}

async function asegurarEsquemaInventarioProductos() {
  if (esquemaAsegurado) return;
  if (promesaEsquema) return promesaEsquema;

  promesaEsquema = (async () => {
    await query(`CREATE TABLE IF NOT EXISTS inventory_stock (
      inventory_id BIGSERIAL PRIMARY KEY,
      legacy_row INTEGER UNIQUE,
      code TEXT NOT NULL DEFAULT '',
      article TEXT NOT NULL DEFAULT '',
      stock_total DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(stock_total >= 0),
      salon DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(salon >= 0),
      deposito DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK(deposito >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await query(`CREATE INDEX IF NOT EXISTS inventory_stock_code_idx ON inventory_stock(code)`);

    await query(`CREATE TABLE IF NOT EXISTS inventory_sheet_sync (
      inventory_id BIGINT PRIMARY KEY REFERENCES inventory_stock(inventory_id) ON DELETE CASCADE,
      pending BOOLEAN NOT NULL DEFAULT TRUE,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await query(`CREATE INDEX IF NOT EXISTS inventory_sheet_sync_pending_idx
      ON inventory_sheet_sync(pending, updated_at)`);

    await query(`CREATE TABLE IF NOT EXISTS product_catalog (
      catalog_id BIGSERIAL PRIMARY KEY,
      legacy_row INTEGER UNIQUE,
      code TEXT NOT NULL,
      article TEXT NOT NULL,
      price DOUBLE PRECISION,
      stock DOUBLE PRECISION NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await query(`ALTER TABLE product_catalog ADD COLUMN IF NOT EXISTS stock DOUBLE PRECISION NOT NULL DEFAULT 0`);
    await query(`CREATE INDEX IF NOT EXISTS product_catalog_code_idx ON product_catalog(code)`);
    await query(`CREATE INDEX IF NOT EXISTS product_catalog_article_idx ON product_catalog(article)`);
    await query(`CREATE TABLE IF NOT EXISTS label_pending_changes (
      code TEXT PRIMARY KEY, revision TEXT NOT NULL
    )`);
    esquemaAsegurado = true;
  })();

  try {
    await promesaEsquema;
  } finally {
    promesaEsquema = null;
  }
}

async function conTransaccionInventarioProductos(callback) {
  const cliente = await obtenerPool().connect();
  try {
    await cliente.query("BEGIN");
    await cliente.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      BLOQUEO_INVENTARIO_PRODUCTOS,
    ]);
    const resultado = await callback(cliente);
    await cliente.query("COMMIT");
    return resultado;
  } catch (error) {
    try { await cliente.query("ROLLBACK"); } catch (_) {}
    throw error;
  } finally {
    cliente.release();
  }
}

function numeroNoNegativo(valor) {
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function filaInventario(row) {
  return {
    inventoryId: Number(row.inventory_id),
    filaGoogle: Number(row.legacy_row) || 0,
    codigo: String(row.code || ""),
    articulo: String(row.article || ""),
    stock: Number(row.stock_total) || 0,
    salon: Number(row.salon) || 0,
    deposito: Number(row.deposito) || 0,
  };
}

function filaCatalogo(row) {
  return {
    codigo: String(row.code || ""),
    articulo: String(row.article || ""),
    precio: row.price === null || row.price === undefined ? null : Number(row.price),
    stock: Number(row.stock) || 0,
  };
}

async function importarInventarioProductosAtomico(datos, claveMigracion) {
  return conTransaccionInventarioProductos(async (cliente) => {
    const ya = await cliente.query(
      "SELECT 1 FROM app_data_migrations WHERE migration_key=$1",
      [claveMigracion],
    );
    if (ya.rowCount) return false;

    const inventario = (datos?.inventario || [])
      .map((producto) => {
        const codigo = String(producto?.codigo || "").trim();
        const articulo = String(producto?.articulo || "").trim();
        if (!codigo && !articulo) return null;
        const legacyRow = Number(producto?.filaGoogle);
        return {
          legacy_row: Number.isInteger(legacyRow) && legacyRow > 0 ? legacyRow : null,
          code: codigo,
          article: articulo,
          stock_total: numeroNoNegativo(producto?.stock),
          salon: numeroNoNegativo(producto?.salon),
          deposito: numeroNoNegativo(producto?.deposito),
        };
      })
      .filter(Boolean);
    if (inventario.length) {
      await cliente.query(
        `INSERT INTO inventory_stock(legacy_row,code,article,stock_total,salon,deposito)
         SELECT legacy_row,code,article,stock_total,salon,deposito
         FROM jsonb_to_recordset($1::jsonb) AS x(
           legacy_row INTEGER, code TEXT, article TEXT, stock_total DOUBLE PRECISION,
           salon DOUBLE PRECISION, deposito DOUBLE PRECISION
         )`,
        [JSON.stringify(inventario)],
      );
    }

    const catalogo = (datos?.catalogo || [])
      .map((producto, indice) => {
        const code = String(producto?.codigo || "").trim();
        const article = String(producto?.articulo || "").trim();
        if (!code || !article) return null;
        const legacyRow = Number(producto?.filaGoogle);
        return {
          legacy_row: Number.isInteger(legacyRow) && legacyRow > 0 ? legacyRow : indice + 2,
          code,
          article,
          price: producto?.precio === null || producto?.precio === undefined || producto?.precio === ""
            ? null
            : Number(producto.precio),
          stock: Number.isFinite(Number(producto?.stock)) ? Number(producto.stock) : 0,
        };
      })
      .filter(Boolean);
    if (catalogo.length) {
      await cliente.query(
        `INSERT INTO product_catalog(legacy_row,code,article,price,stock)
         SELECT legacy_row,code,article,price,stock
         FROM jsonb_to_recordset($1::jsonb) AS x(
           legacy_row INTEGER, code TEXT, article TEXT, price DOUBLE PRECISION, stock DOUBLE PRECISION
         )`,
        [JSON.stringify(catalogo)],
      );
    }

    await cliente.query(
      `INSERT INTO app_data_migrations(migration_key,details)
       VALUES($1,$2::jsonb) ON CONFLICT(migration_key) DO NOTHING`,
      [
        claveMigracion,
        JSON.stringify({
          inventario: (datos?.inventario || []).length,
          catalogo: (datos?.catalogo || []).length,
        }),
      ],
    );
    return true;
  });
}

async function listarInventarioDb(cliente = null) {
  const r = await ejecutarConsulta(
    cliente,
    `SELECT inventory_id,legacy_row,code,article,stock_total,salon,deposito
     FROM inventory_stock
     ORDER BY COALESCE(legacy_row, 2147483647), inventory_id`,
  );
  return r.rows.map(filaInventario);
}

async function buscarInventarioPorCodigoDb(codigo, cliente = null) {
  const r = await ejecutarConsulta(
    cliente,
    `SELECT inventory_id,legacy_row,code,article,stock_total,salon,deposito
     FROM inventory_stock WHERE code=$1
     ORDER BY COALESCE(legacy_row, 2147483647), inventory_id LIMIT 1`,
    [String(codigo || "")],
  );
  return r.rows[0] ? filaInventario(r.rows[0]) : null;
}

async function crearInventarioDb(codigo, articulo, cliente = null) {
  const ejecutar = async (c) => {
    const existente = await buscarInventarioPorCodigoDb(codigo, c);
    if (existente) return existente;
    const siguiente = await c.query(
      "SELECT GREATEST(COALESCE(MAX(legacy_row),1)+1,2) AS siguiente FROM inventory_stock",
    );
    const r = await c.query(
      `INSERT INTO inventory_stock(legacy_row,code,article,stock_total,salon,deposito)
       VALUES($1,$2,$3,0,0,0)
       RETURNING inventory_id,legacy_row,code,article,stock_total,salon,deposito`,
      [Number(siguiente.rows[0]?.siguiente) || 2, String(codigo || ""), String(articulo || "")],
    );
    return filaInventario(r.rows[0]);
  };
  if (cliente) return ejecutar(cliente);
  return conTransaccionInventarioProductos(ejecutar);
}

async function actualizarInventarioDb(producto, { recalcularTotal = false } = {}, cliente = null) {
  const ejecutar = async (c) => {
    let actual = null;
    if (Number(producto?.inventoryId) > 0) {
      const r = await c.query(
        `SELECT inventory_id,legacy_row,code,article,stock_total,salon,deposito
         FROM inventory_stock WHERE inventory_id=$1 FOR UPDATE`,
        [Number(producto.inventoryId)],
      );
      if (r.rows[0]) actual = filaInventario(r.rows[0]);
    }
    if (!actual) actual = await buscarInventarioPorCodigoDb(producto?.codigo, c);
    if (!actual) return null;

    const salon = numeroNoNegativo(producto?.salon);
    const deposito = numeroNoNegativo(producto?.deposito);
    const stockUbicaciones = salon + deposito;
    const stockActual = numeroNoNegativo(producto?.stock);
    const stock = recalcularTotal ? stockUbicaciones : Math.max(stockActual, stockUbicaciones);
    const r = await c.query(
      `UPDATE inventory_stock
       SET code=$2,article=$3,stock_total=$4,salon=$5,deposito=$6,updated_at=NOW()
       WHERE inventory_id=$1
       RETURNING inventory_id,legacy_row,code,article,stock_total,salon,deposito`,
      [
        actual.inventoryId,
        String(producto?.codigo || actual.codigo),
        String(producto?.articulo || actual.articulo),
        stock,
        salon,
        deposito,
      ],
    );
    return filaInventario(r.rows[0]);
  };
  if (cliente) return ejecutar(cliente);
  return conTransaccionInventarioProductos(ejecutar);
}

async function sumarInventarioDb(codigo, ubicacion, cantidad, articuloFallback = "", cliente = null) {
  const ejecutar = async (c) => {
    let producto = await buscarInventarioPorCodigoDb(codigo, c);
    if (!producto) {
      if (!articuloFallback) return null;
      producto = await crearInventarioDb(codigo, articuloFallback, c);
    }
    const delta = numeroNoNegativo(cantidad);
    producto.stock = numeroNoNegativo(producto.stock) + delta;
    if (ubicacion === "deposito") producto.deposito = numeroNoNegativo(producto.deposito) + delta;
    else producto.salon = numeroNoNegativo(producto.salon) + delta;
    const actualizado = await actualizarInventarioDb(producto, { recalcularTotal: false }, c);
    if (actualizado) await marcarInventarioPendienteSheetsDb(actualizado.inventoryId, c);
    return actualizado;
  };
  if (cliente) return ejecutar(cliente);
  return conTransaccionInventarioProductos(ejecutar);
}

async function corregirInventarioDb(codigo, salon, deposito, cliente = null) {
  const ejecutar = async (c) => {
    const producto = await buscarInventarioPorCodigoDb(codigo, c);
    if (!producto) return null;
    producto.salon = numeroNoNegativo(salon);
    producto.deposito = numeroNoNegativo(deposito);
    const actualizado = await actualizarInventarioDb(producto, { recalcularTotal: true }, c);
    if (actualizado) await marcarInventarioPendienteSheetsDb(actualizado.inventoryId, c);
    return actualizado;
  };
  if (cliente) return ejecutar(cliente);
  return conTransaccionInventarioProductos(ejecutar);
}

async function marcarInventarioPendienteSheetsDb(inventoryId, cliente = null) {
  const id = Number(inventoryId);
  if (!Number.isInteger(id) || id <= 0) return;
  await ejecutarConsulta(
    cliente,
    `INSERT INTO inventory_sheet_sync(inventory_id,pending,attempts,last_error,updated_at)
     VALUES($1,TRUE,0,'',NOW())
     ON CONFLICT(inventory_id) DO UPDATE
     SET pending=TRUE, attempts=0, last_error='', updated_at=NOW()`,
    [id],
  );
}

async function listarInventarioPendienteSheetsDb(limite = 100, cliente = null) {
  const max = Math.max(1, Math.min(500, Number(limite) || 100));
  const r = await ejecutarConsulta(
    cliente,
    `SELECT i.inventory_id,i.legacy_row,i.code,i.article,i.stock_total,i.salon,i.deposito
     FROM inventory_sheet_sync s
     JOIN inventory_stock i ON i.inventory_id=s.inventory_id
     WHERE s.pending=TRUE
     ORDER BY s.updated_at ASC
     LIMIT $1`,
    [max],
  );
  return r.rows.map(filaInventario);
}

async function confirmarInventarioSheetsDb(inventoryId, cliente = null) {
  await ejecutarConsulta(
    cliente,
    `UPDATE inventory_sheet_sync
     SET pending=FALSE, attempts=0, last_error='', updated_at=NOW()
     WHERE inventory_id=$1`,
    [Number(inventoryId)],
  );
}

async function registrarErrorInventarioSheetsDb(inventoryId, error, cliente = null) {
  await ejecutarConsulta(
    cliente,
    `UPDATE inventory_sheet_sync
     SET pending=TRUE, attempts=attempts+1, last_error=$2, updated_at=NOW()
     WHERE inventory_id=$1`,
    [Number(inventoryId), String(error || '').slice(0, 2000)],
  );
}

async function actualizarFilaGoogleInventarioDb(inventoryId, filaGoogle, cliente = null) {
  const id = Number(inventoryId);
  const fila = Number(filaGoogle);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(fila) || fila < 2) return;
  const ejecutar = async (c) => {
    // `legacy_row` representa la fila actual de Google Sheets. Si una fila fue
    // reutilizada o cambió durante una alta, liberamos primero el vínculo viejo
    // para evitar inventory_stock_legacy_row_key y luego asignamos el dueño real.
    await c.query(
      `UPDATE inventory_stock
       SET legacy_row=NULL, updated_at=NOW()
       WHERE legacy_row=$2 AND inventory_id<>$1`,
      [id, fila],
    );
    await c.query(
      `UPDATE inventory_stock SET legacy_row=$2, updated_at=NOW() WHERE inventory_id=$1`,
      [id, fila],
    );
  };
  if (cliente) return ejecutar(cliente);
  return conTransaccionInventarioProductos(ejecutar);
}

async function listarCatalogoDb(cliente = null) {
  const r = await ejecutarConsulta(
    cliente,
    `SELECT code,article,price,stock FROM product_catalog
     ORDER BY COALESCE(legacy_row, 2147483647), catalog_id`,
  );
  return r.rows.map(filaCatalogo);
}

async function buscarCatalogoPorCodigoDb(codigo, cliente = null) {
  const r = await ejecutarConsulta(
    cliente,
    `SELECT code,article,price,stock FROM product_catalog WHERE code=$1
     ORDER BY COALESCE(legacy_row, 2147483647), catalog_id LIMIT 1`,
    [String(codigo || "")],
  );
  return r.rows[0] ? filaCatalogo(r.rows[0]) : null;
}

async function reemplazarCatalogoDb(catalogo, cliente = null) {
  const ejecutar = async (c) => {
    const filas = (catalogo || [])
      .map((producto, indice) => ({
        legacy_row: indice + 2,
        code: String(producto?.codigo || "").trim(),
        article: String(producto?.articulo || "").trim(),
        price: producto?.precio === null || producto?.precio === undefined || producto?.precio === ""
          ? null
          : Number(producto.precio),
        stock: Number.isFinite(Number(producto?.stock)) ? Number(producto.stock) : 0,
      }))
      .filter((producto) => producto.code && producto.article);
    // Nunca vaciar el catálogo por un archivo vacío o por filas descartadas.
    // La validación se hace antes del DELETE y dentro de la transacción.
    if (!Array.isArray(catalogo) || catalogo.length === 0 || filas.length === 0) {
      throw new Error("Importación cancelada: el archivo no contiene productos válidos. El catálogo existente se conserva.");
    }
    if (filas.length !== catalogo.length) {
      throw new Error("Importación cancelada: hay productos sin código o nombre. Corregí el archivo antes de reemplazar el catálogo.");
    }
    const codigos = new Set();
    for (const fila of filas) {
      if (codigos.has(fila.code)) {
        throw new Error(`Importación cancelada: código duplicado (${fila.code}). No se modificó el catálogo.`);
      }
      codigos.add(fila.code);
      if ((fila.price !== null && !Number.isFinite(fila.price)) || !Number.isFinite(fila.stock)) {
        throw new Error(`Importación cancelada: precio o stock inválido (${fila.code}).`);
      }
    }
    // La importación reemplaza la tabla completa (DELETE + INSERT), por lo que
    // el trigger UPDATE no puede detectar los cambios de precio. Comparamos
    // contra el catálogo anterior dentro de la misma transacción.
    const anteriores = await c.query(
      `SELECT DISTINCT ON (code) code, price
       FROM product_catalog WHERE code <> ''
       ORDER BY code, COALESCE(legacy_row, 2147483647), catalog_id`,
    );
    const preciosAnteriores = new Map(anteriores.rows.map(f => [f.code, f.price]));
    // La primera carga sin catálogo previo establece la base de comparación.
    const pendientes = filas.filter(f => anteriores.rowCount > 0 &&
      (!preciosAnteriores.has(f.code) || preciosAnteriores.get(f.code) !== f.price));
    await c.query(`INSERT INTO label_pending_changes(code,revision)
      SELECT x.code, txid_current()::text FROM jsonb_to_recordset($1::jsonb) AS x(code TEXT)
      ON CONFLICT(code) DO UPDATE SET revision=EXCLUDED.revision`, [JSON.stringify(pendientes)]);
    await c.query(`DELETE FROM label_pending_changes p WHERE NOT EXISTS
      (SELECT 1 FROM jsonb_to_recordset($1::jsonb) AS x(code TEXT) WHERE x.code=p.code)`, [JSON.stringify(filas)]);
    await c.query("DELETE FROM product_catalog");
    await c.query(
      `INSERT INTO product_catalog(legacy_row,code,article,price,stock)
       SELECT legacy_row,code,article,price,stock
       FROM jsonb_to_recordset($1::jsonb) AS x(
         legacy_row INTEGER, code TEXT, article TEXT, price DOUBLE PRECISION, stock DOUBLE PRECISION
       )`,
      [JSON.stringify(filas)],
    );
    const cambiosPrecio = [];
    const codigosProcesados = new Set();
    for (const fila of filas) {
      if (codigosProcesados.has(fila.code)) continue;
      codigosProcesados.add(fila.code);
      if (!preciosAnteriores.has(fila.code)) continue; // Altas nuevas no son cambios.
      const anterior = preciosAnteriores.get(fila.code);
      if (anterior === fila.price || (anterior == null && fila.price == null)) continue;
      cambiosPrecio.push({
        code: fila.code, nombre: fila.article,
        anterior, nuevo: fila.price,
      });
    }
    if (cambiosPrecio.length) {
      // La tabla de auditoría se crea al iniciar el servidor. Evitamos bloquear
      // la importación inicial si todavía no existe.
      const auditoria = await c.query("SELECT to_regclass('public.catalog_audit_log') AS tabla");
      if (auditoria.rows[0]?.tabla) {
        await c.query(
          `INSERT INTO catalog_audit_log
            (code, nombre, accion, origen, usuario, anterior, nuevo, detalle, operation_id)
           SELECT x.code, x.nombre, 'Precio actualizado', 'Importación Excel',
                  'Sistema', jsonb_build_object('precio', x.anterior),
                  jsonb_build_object('precio', x.nuevo), 'precio',
                  txid_current()::text
           FROM jsonb_to_recordset($1::jsonb) AS x(
             code TEXT, nombre TEXT, anterior DOUBLE PRECISION, nuevo DOUBLE PRECISION
           )`,
          [JSON.stringify(cambiosPrecio)],
        );
      }
    }
  };
  if (cliente) return ejecutar(cliente);
  return conTransaccionInventarioProductos(ejecutar);
}

module.exports = {
  BLOQUEO_INVENTARIO_PRODUCTOS,
  asegurarEsquemaInventarioProductos,
  conTransaccionInventarioProductos,
  importarInventarioProductosAtomico,
  listarInventarioDb,
  buscarInventarioPorCodigoDb,
  crearInventarioDb,
  actualizarInventarioDb,
  sumarInventarioDb,
  corregirInventarioDb,
  marcarInventarioPendienteSheetsDb,
  listarInventarioPendienteSheetsDb,
  confirmarInventarioSheetsDb,
  registrarErrorInventarioSheetsDb,
  actualizarFilaGoogleInventarioDb,
  listarCatalogoDb,
  buscarCatalogoPorCodigoDb,
  reemplazarCatalogoDb,
};
