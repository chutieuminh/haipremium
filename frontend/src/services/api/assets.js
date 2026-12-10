import { API_URL } from './config.js';

const productLogoAliases = {
  "adobe.png": "/logo/adobe-logo.jpg",
  "autodesk.png": "/logo/autodesk-logo.jpg",
  "canva.png": "/logo/canva-logo.jpg",
  "capcut.png": "/logo/capcut-logo.jpg",
  "chatgpt.png": "/logo/chatgpt-logo.jpg",
  "gemini.png": "/logo/gemini-logo.jpg",
  "meitu.png": "/logo/meitu-logo.jpg",
  "microsoft-365.png": "/logo/microsoft365-logo.jpg",
};
// Recognize original uploaded filenames for the catalog artwork bundled with the frontend.
const uploadedProductLogoAliases = {
  "020334cc-4a9b-4d10-a417-98cda9013e7c.jpg": "/logo/adobe-logo.jpg",
  "029a976f-7f84-4cca-aff8-918432354706.jpg": "/logo/microsoft365-logo.jpg",
  "38265795-ed9e-48f4-ab89-eff22efb96aa.jpg": "/logo/capcut-logo.jpg",
  "69396ad9-81cd-4dcf-bd08-0aa30d01ced9.jpg": "/logo/canva-logo.jpg",
  "819b695c-0c20-4408-a6fd-d5d3d0ce57a5.jpg": "/logo/meitu-logo.jpg",
  "ac5c909f-3104-4260-bfe3-3f03bb558593.jpg": "/logo/gemini-logo.jpg",
  "aedde6f9-1583-4393-9b9b-2642c5923678.jpg": "/logo/chatgpt-logo.jpg",
  "e0f09438-e82d-424b-8a9d-92dadb16a999.jpg": "/logo/autodesk-logo.jpg",
  "69cbaee9-10f0-4d5d-97e1-94f62ca2ff65.png": "/logo/bundle-logo.png",
  "c5177924-3690-44da-803e-c032c79ae7e9.png": "/logo/bundle-logo.png",
};

export const assetUrl = (path) => {
  if (!path) return "";
  const uploadedLogo = path.match(/(?:^|\/)uploads\/products\/([^/?#]+)(?:[?#].*)?$/i);
  if (uploadedLogo && Object.hasOwn(uploadedProductLogoAliases, uploadedLogo[1])) return uploadedProductLogoAliases[uploadedLogo[1]];
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/assets/logos/")) {
    const filename = path.split("/").pop();
    if (productLogoAliases[filename]) return productLogoAliases[filename];
    // Retired catalog art is now represented by the brand icon.
    return "/assets/brand-icon.svg";
  }
  if (path === "/assets/brand-logo.svg") return "/assets/brand-icon.svg";
  if (path.startsWith("/assets/") || path.startsWith("/logo/")) return path;
  const origin = API_URL.replace(/\/api\/v1\/?$/, "");
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
};
