import 'dotenv/config';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { usernameValid,passwordValid,cleanText,inviteValid } from './validation.js';
const secret=process.env.JWT_SECRET;
if(!secret||secret.length<32)throw Error('Configure JWT_SECRET (32+ characters)');
const app=express(),http=createServer(app),io=new Server(http,{maxHttpBufferSize:16384});
app.disable('x-powered-by');
app.use(express.json({limit:'16kb'}));
const User=mongoose.model('User',new mongoose.Schema({username:{type:String,unique:true,required:true},password:{type:String,required:true}}));
const Room=mongoose.model('Room',new mongoose.Schema({name:{type:String,required:true},invite:{type:String,unique:true},members:[{type:mongoose.Schema.Types.ObjectId,ref:'User'}]},{timestamps:true}));
const Message=mongoose.model('Message',new mongoose.Schema({room:{type:mongoose.Schema.Types.ObjectId,index:true},sender:{type:mongoose.Schema.Types.ObjectId},username:String,text:String},{timestamps:true}));
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const verify=token=>jwt.verify(token,secret,{algorithms:['HS256']});
const auth=(req,res,next)=>{try{req.user=verify(req.headers.authorization?.split(' ')[1]);next()}catch{res.status(401).json({error:'Sign in again'})}};
app.use('/api/auth',rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:true,legacyHeaders:false,message:{error:'Too many attempts. Try later.'}}));
app.post('/api/auth/:mode',wrap(async(req,res)=>{
 const {username,password}=req.body||{};
 if(!usernameValid(username)||!passwordValid(password))return res.status(400).json({error:'Use a 3–24 character username and an 8–72 byte password.'});
 const name=username.toLowerCase();let user=await User.findOne({username:name});
 if(req.params.mode==='register'){if(user)return res.status(409).json({error:'Username taken'});user=await User.create({username:name,password:await bcrypt.hash(password,12)});}
 else if(req.params.mode!=='login'||!user||!await bcrypt.compare(password,user.password))return res.status(401).json({error:'Invalid credentials'});
 res.json({token:jwt.sign({sub:String(user._id),username:user.username},secret,{expiresIn:'2h'}),username:user.username});
}));
app.use('/api',auth,rateLimit({windowMs:60000,limit:120,standardHeaders:true,legacyHeaders:false,message:{error:'Too many requests'}}));
const roomInfo=r=>({_id:String(r._id),name:r.name,invite:r.invite,memberCount:r.members.length});
app.get('/api/rooms',wrap(async(req,res)=>res.json((await Room.find({members:req.user.sub}).sort('-createdAt')).map(roomInfo))));
app.post('/api/rooms',wrap(async(req,res)=>{
 const name=cleanText(req.body?.name,60);if(!name)return res.status(400).json({error:'Room name must be 1–60 characters'});
 if(await Room.countDocuments({members:req.user.sub})>=50)return res.status(400).json({error:'Room limit reached'});
 res.status(201).json(roomInfo(await Room.create({name,invite:randomBytes(12).toString('hex'),members:[req.user.sub]})));
}));
app.post('/api/rooms/join',wrap(async(req,res)=>{
 const code=req.body?.invite;if(!inviteValid(code))return res.status(400).json({error:'Invalid invite code'});
 const existing=await Room.findOne({invite:code});if(!existing)return res.status(404).json({error:'Invite not found'});
 if(existing.members.some(x=>String(x)===req.user.sub))return res.json(roomInfo(existing));
 if(await Room.countDocuments({members:req.user.sub})>=50)return res.status(400).json({error:'Room limit reached'});
 const room=await Room.findOneAndUpdate({_id:existing._id,$expr:{$lt:[{$size:'$members'},50]}},{$addToSet:{members:req.user.sub}},{new:true});
 if(!room)return res.status(409).json({error:'Room is full'});res.json(roomInfo(room));
}));
app.use('/api',(req,res)=>res.status(404).json({error:'Not found'}));
app.use(express.static('dist'));app.get('*',(req,res)=>res.sendFile(path.resolve('dist/index.html')));
app.use((err,req,res,next)=>res.status(err.code===11000?409:err.status===400?400:500).json({error:'Request could not be completed'}));
io.use((socket,next)=>{try{socket.data.user=verify(socket.handshake.auth.token);next()}catch{next(Error('Sign in again'))}});
const channel=id=>'room:'+id;
const presence=async id=>{if(!id)return;const sockets=await io.in(channel(id)).fetchSockets();io.to(channel(id)).emit('presence',{room:id,users:[...new Set(sockets.map(s=>s.data.user.username))]})};
io.on('connection',socket=>{
 const user=socket.data.user;
 const expiry=setTimeout(()=>socket.disconnect(true),Math.max(0,user.exp*1000-Date.now()));
 let active=null,lastTyping=0,lastMessage=0,joining=false;
 const member=async id=>typeof id==='string'&&mongoose.isValidObjectId(id)&&await Room.exists({_id:id,members:user.sub});
 const reply=(ack,fn)=>{if(typeof ack!=='function')return;Promise.resolve().then(fn).then(data=>ack({ok:true,...data})).catch(e=>ack({ok:false,error:e.message==='Not a room member'?'Not a room member':'Request failed'}))};
 socket.on('join',(payload,ack)=>reply(ack,async()=>{
  const room=payload?.room;
  if(joining)throw Error('Request failed');joining=true;
  try{if(!await member(room))throw Error('Not a room member');
  const old=active;if(old){await socket.leave(channel(old));await presence(old);}
  active=room;await socket.join(channel(room));
  const messages=(await Message.find({room}).sort({createdAt:-1,_id:-1}).limit(100).lean()).reverse();
  await presence(room);return {room,messages};
  }finally{joining=false;}
 }));
 socket.on('message',(payload,ack)=>reply(ack,async()=>{
  const room=payload?.room,text=payload?.text;
  const value=cleanText(text,2000);
  if(!value||room!==active||Date.now()-lastMessage<500)return {accepted:false};
  lastMessage=Date.now();if(!await member(room))throw Error('Not a room member');
  const msg=await Message.create({room,sender:user.sub,username:user.username,text:value});
  io.to(channel(room)).emit('message',msg.toObject());return {accepted:true};
 }));
 socket.on('typing',payload=>{const room=payload?.room;if(active&&room===active&&Date.now()-lastTyping>700){lastTyping=Date.now();socket.to(channel(room)).emit('typing',{room,username:user.username});}});
 socket.on('disconnect',()=>{clearTimeout(expiry);presence(active).catch(()=>{});});
});
await mongoose.connect(process.env.MONGODB_URI);
await Promise.all([User.init(),Room.init()]);
http.listen(Number(process.env.PORT||3001),process.env.HOST||'127.0.0.1',()=>console.log('PulseChat ready'));
