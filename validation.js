export const usernameValid=v=>typeof v==='string'&&/^[a-zA-Z0-9_]{3,24}$/.test(v);
export const passwordValid=v=>typeof v==='string'&&v.length>=8&&Buffer.byteLength(v)<=72;
export const cleanText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max?v.trim():null;
export const inviteValid=v=>typeof v==='string'&&/^[a-f0-9]{24}$/.test(v);
