import express from 'express';
import registerPublicProductRoutes from '../modules/products/public.routes.js';
import registerPublicSettingsRoutes from '../modules/settings/public.routes.js';

const router = express.Router();
registerPublicProductRoutes(router);
registerPublicSettingsRoutes(router);

export default router;
