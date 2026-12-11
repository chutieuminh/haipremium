import { Op } from 'sequelize';
import { AuditLog,User } from '../../models.js';
import { success } from '../../common/http.js';
import { escapeLike, pageParams } from '../../services/validation.js';
import { pageMeta } from '../admin-shared.js';
export async function getAuditLogs(req,res){
 const page=pageParams(req.query,30),where={};
 if(req.query.q){const q='%'+escapeLike(req.query.q,100)+'%';where[Op.or]=[{action:{[Op.like]:q}},{entityType:{[Op.like]:q}},{'$actor.email$':{[Op.like]:q}}];}
 const {rows,count}=await AuditLog.findAndCountAll({where,include:[{model:User,as:'actor',attributes:['id','fullName','email']}],order:[['createdAt','DESC'],['id','DESC']],limit:page.limit,offset:page.offset});
 return success(res,rows,'',200,pageMeta(page,count));
}
