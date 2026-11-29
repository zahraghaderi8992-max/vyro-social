import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply = (body: unknown, status=200) => new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async (req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const authorization=req.headers.get("Authorization")||"", token=authorization.replace(/^Bearer\\s+/i,""), apiKey=req.headers.get("apikey")||"";
 if(!token||!apiKey)return reply({error:"Authentication required"},401);
 const url=Deno.env.get("SUPABASE_URL"), anonKey=Deno.env.get("SUPABASE_ANON_KEY"), serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anonKey||!serviceKey)return reply({error:"Support service is not configured"},503);
 const authClient=createClient(url,anonKey,{global:{headers:{Authorization:"Bearer "+token}}});
 const {data:authData,error:authError}=await authClient.auth.getUser(token);
 if(authError||!authData.user)return reply({error:"Invalid session"},401);
 const user=authData.user;
 let body:Record<string,unknown>;try{body=await req.json()}catch{return reply({error:"Invalid JSON"},400)}
 const action=String(body.action||"list");
 const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  if(action==="submit"){
   const content=typeof body.content==="string"?body.content.trim():"";
   const allowed=["general","account","security","bug","suggestion"];
   const category=allowed.includes(String(body.category))?String(body.category):"general";
   if(content.length<1||content.length>4000)return reply({error:"پیام باید بین ۱ تا ۴۰۰۰ نویسه باشد."},400);
   const {count,error:rateError}=await admin.schema("private").from("anonymous_support_message_owners").select("message_id",{count:"exact",head:true}).eq("user_id",user.id).gte("created_at",new Date(Date.now()-3600000).toISOString());
   if(rateError)throw rateError;if((count||0)>=5)return reply({error:"در هر ساعت حداکثر ۵ پیام پشتیبانی می‌توانی ارسال کنی."},429);
   const {data:message,error:insertError}=await admin.from("anonymous_support_messages").insert({content,category}).select("id,content,category,status,admin_reply,created_at,replied_at").single();
   if(insertError||!message)throw insertError||new Error("Could not create support message");
   const {error:ownerError}=await admin.schema("private").from("anonymous_support_message_owners").insert({message_id:message.id,user_id:user.id});
   if(ownerError){await admin.from("anonymous_support_messages").delete().eq("id",message.id);throw ownerError}
   return reply({ok:true,message});
  }
  if(action==="list"){
   const {data:owned,error:ownerError}=await admin.schema("private").from("anonymous_support_message_owners").select("message_id,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);
   if(ownerError)throw ownerError;const ids=(owned||[]).map((row:any)=>row.message_id);if(!ids.length)return reply({ok:true,items:[]});
   const {data:items,error}=await admin.from("anonymous_support_messages").select("id,content,category,status,admin_reply,created_at,replied_at").in("id",ids).order("created_at",{ascending:false});
   if(error)throw error;return reply({ok:true,items:items||[]});
  }
  if(action==="reply"){
   const {data:profile,error:profileError}=await admin.from("profiles").select("role").eq("id",user.id).maybeSingle();
   if(profileError)throw profileError;if(!profile||!["owner","admin"].includes(profile.role))return reply({error:"اجازهٔ پاسخ‌گویی به پیام‌های پشتیبانی را نداری."},403);
   const messageId=String(body.message_id||""), text=typeof body.reply==="string"?body.reply.trim():"";
   if(!/^[0-9a-f-]{36}$/i.test(messageId)||text.length<1||text.length>4000)return reply({error:"شناسهٔ پیام یا متن پاسخ معتبر نیست."},400);
   const {data,error}=await admin.from("anonymous_support_messages").update({admin_reply:text,status:"replied",reply_by:user.id,replied_at:new Date().toISOString()}).eq("id",messageId).select("id,content,category,status,admin_reply,created_at,replied_at").single();
   if(error)throw error;return reply({ok:true,message:data});
  }
  return reply({error:"Unknown action"},400);
 }catch(error){console.error("Anonymous support error:",error);return reply({error:"سرویس پیام ناشناس موقتاً پاسخ نداد."},500)}
});