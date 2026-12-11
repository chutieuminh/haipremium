import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';

// Additive only: legacy names, prices and order snapshots are never rewritten.
export async function ensureCatalogColumns(query = sequelize.getQueryInterface()) {
  const columns = {
    users: {
      googleSubject: { type: DataTypes.STRING(255).BINARY, allowNull: true },
      adminPermissions: { type: DataTypes.JSON, allowNull: true },
      internalNote: { type: DataTypes.TEXT, allowNull: true },
    },
    order_items: {
      unitCostSnapshot:{type:DataTypes.DECIMAL(12,2),allowNull:true},
      durationSnapshot:{type:DataTypes.STRING(80),allowNull:true},
      warrantyDaysSnapshot:{type:DataTypes.INTEGER.UNSIGNED,allowNull:true},
      warrantyModeSnapshot:{type:DataTypes.STRING(10),allowNull:true},
      activatedAt:{type:DataTypes.DATE,allowNull:true},
      expiresAt:{type:DataTypes.DATE,allowNull:true},
      warrantyExpiresAt:{type:DataTypes.DATE,allowNull:true},
    },
    orders: {
      extraCost:{type:DataTypes.DECIMAL(12,2),allowNull:false,defaultValue:0},
      renewalItemId:{type:DataTypes.INTEGER.UNSIGNED,allowNull:true},
      renewalOrderCode:{type:DataTypes.STRING(40),allowNull:true},
      telegramPending:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
      telegramNextAttemptAt:{type:DataTypes.DATE,allowNull:true},
      telegramAttempts:{type:DataTypes.INTEGER.UNSIGNED,allowNull:false,defaultValue:0},
    },
    support_requests: {telegramPending:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},telegramNextAttemptAt:{type:DataTypes.DATE,allowNull:true},telegramAttempts:{type:DataTypes.INTEGER.UNSIGNED,allowNull:false,defaultValue:0}},
    products: {sortOrder:{type:DataTypes.INTEGER.UNSIGNED,allowNull:false,defaultValue:0}},
    product_packages: {
      costPrice:{type:DataTypes.DECIMAL(12,2),allowNull:true},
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
  const supportIndexes=await query.showIndex('support_requests');
  if(!supportIndexes.some(i=>i.name==='hp_support_telegram_due')){try{await query.addIndex('support_requests',['telegramPending','telegramNextAttemptAt'],{name:'hp_support_telegram_due'});}catch(error){if((error.original?.code||error.parent?.code)!=='ER_DUP_KEYNAME')throw error;}}
  const userIndexes = await query.showIndex('users');
  const googleIndex = userIndexes.find(i => i.name === 'hp_users_google_subject');
  if (googleIndex && !googleIndex.unique) throw new Error('Google subject index must be unique');
  if (!googleIndex) {
    try { await query.addIndex('users', ['googleSubject'], { name: 'hp_users_google_subject', unique: true }); }
    catch (error) { if ((error.original?.code || error.parent?.code) !== 'ER_DUP_KEYNAME') throw error; }
  }
  const itemIndexes = await query.showIndex('order_items');
  if(!itemIndexes.some(i=>i.name==='hp_order_items_expiry')){
    try{await query.addIndex('order_items',['expiresAt'],{name:'hp_order_items_expiry'});}catch(error){if((error.original?.code||error.parent?.code)!=='ER_DUP_KEYNAME')throw error;}
  }
  const indexes = await query.showIndex('orders');
  if(!indexes.some(i=>i.name==='hp_orders_finance')){try{await query.addIndex('orders',['orderStatus','completedAt'],{name:'hp_orders_finance'});}catch(error){if((error.original?.code||error.parent?.code)!=='ER_DUP_KEYNAME')throw error;}}
  if (!indexes.some(index => index.name === 'hp_orders_renewal')) {
    try { await query.addIndex('orders', ['userId','renewalItemId','orderStatus'], { name: 'hp_orders_renewal' }); }
    catch (error) { if ((error.original?.code || error.parent?.code)!=='ER_DUP_KEYNAME') throw error; }
  }
  if (!indexes.some(index => index.name === 'hp_orders_telegram_due')) {
    try { await query.addIndex('orders', ['telegramPending', 'telegramNextAttemptAt'], { name: 'hp_orders_telegram_due' }); }
    catch (error) { if ((error.original?.code || error.parent?.code) !== 'ER_DUP_KEYNAME') throw error; }
  }
}

// Repair only the finance columns if an older database was used without the startup migration.
let financeRepair;
export function ensureFinanceColumns(query = sequelize.getQueryInterface()) {
  if (!financeRepair) {
    financeRepair = (async()=>{
      const columns={
        orders:{extraCost:{type:DataTypes.DECIMAL(12,2),allowNull:false,defaultValue:0}},
        order_items:{unitCostSnapshot:{type:DataTypes.DECIMAL(12,2),allowNull:true}},
        product_packages:{costPrice:{type:DataTypes.DECIMAL(12,2),allowNull:true}},
      };
      for(const [table,defs] of Object.entries(columns)){
        const existing=await query.describeTable(table);
        for(const [name,definition] of Object.entries(defs))if(!existing[name]){
          try{await query.addColumn(table,name,definition);}
          catch(error){if((error.original?.code||error.parent?.code)!=='ER_DUP_FIELDNAME')throw error;}
        }
      }
    })().finally(()=>{financeRepair=null;});
  }
  return financeRepair;
}
