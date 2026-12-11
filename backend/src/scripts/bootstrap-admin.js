import bcrypt from 'bcryptjs';
import { sequelize } from '../config.js';
import { User } from '../models.js';
import { AppError } from '../common/http.js';
try {
  const email=String(process.env.SEED_ADMIN_EMAIL||'').trim().toLowerCase();
  const password=process.env.SEED_ADMIN_PASSWORD||'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<12||Buffer.byteLength(password)>72)throw new AppError('Set SEED_ADMIN_EMAIL and a strong 12-72 byte SEED_ADMIN_PASSWORD first.',422);
  await sequelize.authenticate();
  await sequelize.transaction(async transaction=>{
    const existing=await User.findOne({where:{email},transaction,lock:transaction.LOCK.UPDATE});
    if(existing){if(existing.role!=='admin')throw new AppError('Email already belongs to a customer; refusing to promote.',409); console.log('Admin already exists; no changes.');return;}
    await User.create({email,fullName:'Hải Premium Admin',passwordHash:await bcrypt.hash(password,12),role:'admin',adminPermissions:null,status:'active'},{transaction});
    console.log('Admin created.');
  });
} catch(error){console.error(error instanceof AppError?error.message:error.name);process.exitCode=1;}
finally{await sequelize.close();}
