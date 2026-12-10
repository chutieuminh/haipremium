import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';

// Additive only: legacy names, prices and order snapshots are never rewritten.
export async function ensureCatalogColumns(query = sequelize.getQueryInterface()) {
  const columns = {
    products: {sortOrder:{type:DataTypes.INTEGER.UNSIGNED,allowNull:false,defaultValue:0}},
    product_packages: {
      sortOrder:{type:DataTypes.INTEGER.UNSIGNED,allowNull:false,defaultValue:0},
      warrantyMode:{type:DataTypes.ENUM('none','days','full'),allowNull:true},
      sharedUsers:{type:DataTypes.STRING(40),allowNull:true},
      deletedAt:{type:DataTypes.DATE,allowNull:true},
    },
  };
  for(const [table,defs] of Object.entries(columns)) {
    const existing=await query.describeTable(table);
    for(const [name,definition] of Object.entries(defs)) if(!existing[name]) {
      try { await query.addColumn(table,name,definition); }
      catch(error) { if((error.original?.code || error.parent?.code)!=='ER_DUP_FIELDNAME') throw error; }
    }
  }
}
