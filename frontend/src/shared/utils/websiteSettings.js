export const lines=(raw,fallback=[])=>typeof raw==='string'&&raw.trim()?raw.split('\n').map(x=>x.trim()).filter(Boolean):fallback;
