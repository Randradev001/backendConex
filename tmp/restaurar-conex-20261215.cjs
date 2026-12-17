const sql = require('mssql');
const assert = require('node:assert/strict');
const { buildSqlServerConfig } = require('../src/config/sqlServerConfig');

const aperp = process.env.LOCAL_RESTORE_TARGET === 'BDAPERP';
const active = aperp ? 'BDAPERP' : 'CONEX';
const prefix = aperp ? 'aperp' : 'conex';
const incoming = aperp ? '/var/opt/mssql/aperp_valid_20261215.bak' : '/var/opt/mssql/conex_input_20261215.bak';
const previousBackup = `/var/opt/mssql/${prefix}_previous_20261215.bak`;
const candidate = `${active}_MIGRACION`;
const previous = `${active}_ANTES_20261215`;
const literal = (value) => "N'" + String(value).replaceAll("'", "''") + "'";

async function main() {
  const config = buildSqlServerConfig({ database: 'master' });
  assert.ok(['localhost', '127.0.0.1'].includes(config.server));
  assert.equal(config.port, 1433);
  assert.equal(config.options.instanceName, undefined);
  const pool = await new sql.ConnectionPool({ ...config, requestTimeout: 0 }).connect();
  const query = (statement) => pool.request().query(aperp
    ? statement.replace(/\bCONEX_MIGRACION\b/g, candidate).replace(/\bCONEX_ANTES_20261215\b/g, previous).replace(/\bCONEX\b/g, active)
    : statement);
  try {
    switch (process.argv[2]) {
      case 'restore': {
        const existing = await query("SELECT name FROM sys.databases WHERE name IN ('CONEX','CONEX_MIGRACION','CONEX_ANTES_20261215')");
        assert.deepEqual(existing.recordset.map(({ name }) => name), [active]);
        const headers = await query(`RESTORE HEADERONLY FROM DISK=${literal(incoming)}`);
        const full = headers.recordset.filter((row) => row.BackupType === 1).at(-1);
        assert.equal(full?.DatabaseName?.toUpperCase(), active);
        const position = Number(full.Position);
        assert.ok(Number.isInteger(position) && position >= 1);
        console.log({ database: full.DatabaseName, backupFinished: full.BackupFinishDate, position });
        await query(`RESTORE VERIFYONLY FROM DISK=${literal(incoming)} WITH FILE=${position}`);
        const files = (await query(`RESTORE FILELISTONLY FROM DISK=${literal(incoming)} WITH FILE=${position}`)).recordset;
        const moves = files.map(({ LogicalName, Type }, index) => {
          assert.ok(['D','L'].includes(Type));
          return `MOVE ${literal(LogicalName)} TO ${literal(`/var/opt/mssql/data/${prefix}_candidate_20261215_${index}.${Type === 'L' ? 'ldf' : 'mdf'}`)}`;
        });
        await query(`RESTORE DATABASE [${candidate}] FROM DISK=${literal(incoming)} WITH FILE=${position}, ${moves.join(', ')}`);
        console.log('Restaurada ' + candidate);
        break;
      }
      case 'compare': {
        const diff = await query(`
          WITH actual AS (
            SELECT s.name esquema,t.name objeto,c.name columna FROM CONEX.sys.tables t
            JOIN CONEX.sys.schemas s ON s.schema_id=t.schema_id
            JOIN CONEX.sys.columns c ON c.object_id=t.object_id
          ), candidata AS (
            SELECT s.name esquema,t.name objeto,c.name columna FROM CONEX_MIGRACION.sys.tables t
            JOIN CONEX_MIGRACION.sys.schemas s ON s.schema_id=t.schema_id
            JOIN CONEX_MIGRACION.sys.columns c ON c.object_id=t.object_id
          )
          SELECT a.esquema,a.objeto,STRING_AGG(CONVERT(nvarchar(max),a.columna),', ') faltantes
          FROM actual a LEFT JOIN candidata c ON c.esquema COLLATE DATABASE_DEFAULT=a.esquema COLLATE DATABASE_DEFAULT
            AND c.objeto COLLATE DATABASE_DEFAULT=a.objeto COLLATE DATABASE_DEFAULT
            AND c.columna COLLATE DATABASE_DEFAULT=a.columna COLLATE DATABASE_DEFAULT
          WHERE c.columna IS NULL GROUP BY a.esquema,a.objeto ORDER BY a.esquema,a.objeto;
        `);
        console.table(diff.recordset);
        break;
      }
      case 'check': {
        await query(`DBCC CHECKDB([${candidate}]) WITH NO_INFOMSGS, ALL_ERRORMSGS`);
        console.log('DBCC CHECKDB correcto');
        break;
      }
      case 'migrate': {
        assert.ok(aperp);
        const fs = require('node:fs');
        const root = '/Users/randradev/Proyect2026/APERP/backendAperpBodega/database';
        const files = [
          '20261109_prefacturas_guias_facturas.sql',
          '20261109_pulsar_factura33_emision.sql',
          '20261214_prefactura_valorizacion_gx8.sql',
          '20261215_factura_conex_gx80_equivalencia.sql',
          'controlClientes/20261012_control_clientes.sql',
          'controlClientes/20261013_mercado_pago.sql',
          'controlClientes/20261013_pagos_agrupados.sql'
        ];
        const dbPool = await new sql.ConnectionPool({ ...config, database: candidate, requestTimeout: 0 }).connect();
        try {
          for (const file of files) {
            const source = fs.readFileSync(root + '/' + file, 'utf8')
              .replace(/^\s*USE\s+\[?BDAPERP\]?\s*;?[ \t]*$/gim, '');
            assert.ok(!/^\s*USE\s/m.test(source), file);
            for (const batch of source.split(/^\s*GO\s*$/gim).map(s => s.trim()).filter(Boolean))
              await dbPool.request().batch(batch);
            console.log(file);
          }
        } finally {
          await dbPool.close();
        }
        break;
      }
      case 'align': {
        const fields = (await query(`
          SELECT s.name esquema,t.name tabla,c.name columna,y.name tipo,c.max_length largo,
            c.precision precision,c.scale escala,c.is_identity identidad,c.is_computed calculada,d.definition defecto
          FROM CONEX.sys.tables t
          JOIN CONEX.sys.schemas s ON s.schema_id=t.schema_id
          JOIN CONEX.sys.columns c ON c.object_id=t.object_id
          JOIN CONEX.sys.types y ON y.user_type_id=c.user_type_id
          LEFT JOIN CONEX.sys.default_constraints d ON d.object_id=c.default_object_id
          JOIN CONEX_MIGRACION.sys.schemas ns ON ns.name COLLATE DATABASE_DEFAULT=s.name COLLATE DATABASE_DEFAULT
          JOIN CONEX_MIGRACION.sys.tables nt ON nt.schema_id=ns.schema_id AND nt.name COLLATE DATABASE_DEFAULT=t.name COLLATE DATABASE_DEFAULT
          LEFT JOIN CONEX_MIGRACION.sys.columns nc ON nc.object_id=nt.object_id AND nc.name COLLATE DATABASE_DEFAULT=c.name COLLATE DATABASE_DEFAULT
          WHERE nc.column_id IS NULL AND t.name NOT IN ('dtproperties','GUIASD_Back')
          ORDER BY s.name,t.name,c.column_id;
        `)).recordset;
        const identifier = (value) => '[' + String(value).replaceAll(']', ']]') + ']';
        const statements = fields.map(({esquema,tabla,columna,tipo,largo,precision,escala,identidad,calculada,defecto}) => {
          assert.ok(!identidad && !calculada);
          assert.match(tipo,/^(char|varchar|nchar|nvarchar|binary|varbinary|decimal|numeric|datetime|datetime2|date|smallint|int|bigint|bit|money|smallmoney|float|real|tinyint|smalldatetime)$/);
          let args = '';
          if (/^(n?(var)?char|(var)?binary)$/.test(tipo))
            args = `(${largo === -1 ? 'max' : largo / (tipo.startsWith('n') ? 2 : 1)})`;
          if (tipo === 'decimal' || tipo === 'numeric') args = `(${precision},${escala})`;
          if (tipo === 'datetime2') args = `(${escala})`;
          const table = [esquema,tabla].map(identifier).join('.');
          return `ALTER TABLE ${table} ADD ${identifier(columna)} ${tipo}${args} NULL${defecto ? ' DEFAULT ' + defecto : ''};`;
        });
        const sqlText = `USE [${candidate}]; SET XACT_ABORT ON; BEGIN TRANSACTION;\n${statements.join('\n')}\nCOMMIT;`;
        if (process.argv[3] === '--apply') {
          await query(sqlText);
          console.log(`Columnas faltantes agregadas: ${fields.length}`);
        } else console.log(sqlText);
        break;
      }
      case 'backup': {
        await query(`BACKUP DATABASE [CONEX] TO DISK=${literal(previousBackup)} WITH COPY_ONLY, CHECKSUM, COMPRESSION`);
        await query(`RESTORE VERIFYONLY FROM DISK=${literal(previousBackup)} WITH CHECKSUM`);
        console.log('Respaldo anterior verificado');
        break;
      }
      case 'switch': {
        const names = await query(`SELECT name,state_desc FROM sys.databases WHERE name IN ('CONEX','${candidate}','${previous}') ORDER BY name`);
        assert.deepEqual(names.recordset.map(({ name, state_desc }) => [name, state_desc]), [[active,'ONLINE'],[candidate,'ONLINE']]);
        await query(`RESTORE VERIFYONLY FROM DISK=${literal(previousBackup)} WITH CHECKSUM`);
        await query(`ALTER DATABASE [${candidate}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; ALTER DATABASE [CONEX] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;`);
        try {
          await query(`ALTER DATABASE [CONEX] MODIFY NAME = [${previous}]; ALTER DATABASE [${candidate}] MODIFY NAME = [CONEX];`);
        } catch (error) {
          await query(`IF DB_ID('CONEX') IS NULL AND DB_ID('${previous}') IS NOT NULL ALTER DATABASE [${previous}] MODIFY NAME = [CONEX];`);
          throw error;
        } finally {
          await query(`ALTER DATABASE [CONEX] SET MULTI_USER; IF DB_ID('${candidate}') IS NOT NULL ALTER DATABASE [${candidate}] SET MULTI_USER; IF DB_ID('${previous}') IS NOT NULL ALTER DATABASE [${previous}] SET MULTI_USER;`);
        }
        console.log(active + ' activa. Base anterior conservada como ' + previous);
        break;
      }
      default:
        throw new Error('Operación desconocida');
    }
  } finally {
    await pool.close();
  }
}

main().catch((error) => {
  console.error(error.precedingErrors?.map(({ message }) => message).join('\n') || error.message);
  process.exitCode = 1;
});
