const express=require("express");
const session=require("express-session");
const bcrypt=require("bcryptjs");
const multer=require("multer");
const {Pool}=require("pg");
const {createClient}=require("@supabase/supabase-js");
const path=require("path");

const app=express();
const PORT=process.env.PORT||3000;
if(!process.env.DATABASE_URL) console.warn("DATABASE_URL is missing");
if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY) console.warn("Supabase Storage variables are missing");

const pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.DATABASE_URL?.includes("supabase")?{rejectUnauthorized:false}:undefined});
const supabase=createClient(process.env.SUPABASE_URL||"https://example.invalid",process.env.SUPABASE_SERVICE_ROLE_KEY||"missing");
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:50*1024*1024}});

app.use(express.json());
app.use(express.urlencoded({extended:true}));
app.use(session({
 secret:process.env.SESSION_SECRET||"CHANGE_THIS_TO_A_LONG_RANDOM_SECRET",
 resave:false,saveUninitialized:false,
 cookie:{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:1000*60*60*8}
}));
app.use(express.static(path.join(__dirname,"public")));

async function init(){
 await pool.query(`
 CREATE TABLE IF NOT EXISTS students(
  id BIGSERIAL PRIMARY KEY,name TEXT NOT NULL,student_no TEXT UNIQUE NOT NULL,
  parent_phone TEXT NOT NULL,password_hash TEXT NOT NULL,grade TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
 );
 CREATE TABLE IF NOT EXISTS lessons(
  id BIGSERIAL PRIMARY KEY,title TEXT NOT NULL,description TEXT DEFAULT '',
  grade TEXT NOT NULL,video_url TEXT DEFAULT '',file_url TEXT DEFAULT '',
  file_name TEXT DEFAULT '',created_at TIMESTAMPTZ DEFAULT now()
 );
 CREATE TABLE IF NOT EXISTS admins(
  id BIGSERIAL PRIMARY KEY,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
 );`);
 const admin=await pool.query("SELECT id FROM admins LIMIT 1");
 if(!admin.rowCount){
   const hash=await bcrypt.hash(process.env.INITIAL_ADMIN_PASSWORD||"ChangeMe_12345",12);
   await pool.query("INSERT INTO admins(username,password_hash) VALUES($1,$2)",[process.env.INITIAL_ADMIN_USERNAME||"fayza_admin",hash]);
 }
}
const studentAuth=(req,res,next)=>req.session.studentId?next():res.status(401).json({error:"غير مسجل"});
const adminAuth=(req,res,next)=>req.session.adminId?next():res.status(401).json({error:"غير مصرح"});

app.post("/api/login",async(req,res)=>{
 try{
  const {name,studentNo,parentPhone,password,grade}=req.body;
  const q=await pool.query("SELECT * FROM students WHERE name=$1 AND student_no=$2 AND parent_phone=$3 AND grade=$4",[name?.trim(),studentNo?.trim(),parentPhone?.trim(),grade]);
  if(!q.rowCount||!(await bcrypt.compare(password||"",q.rows[0].password_hash))) return res.status(401).json({error:"بيانات تسجيل الدخول غير صحيحة"});
  req.session.studentId=q.rows[0].id;
  res.json({student:{name:q.rows[0].name,studentNo:q.rows[0].student_no,grade:q.rows[0].grade}});
 }catch(e){console.error(e);res.status(500).json({error:"حدث خطأ في الخادم"});}
});
app.post("/api/logout",(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/lessons",studentAuth,async(req,res)=>{
 const s=await pool.query("SELECT grade FROM students WHERE id=$1",[req.session.studentId]);
 const q=await pool.query("SELECT id,title,description,video_url,file_url,file_name FROM lessons WHERE grade=$1 ORDER BY id DESC",[s.rows[0].grade]);
 res.json({lessons:q.rows});
});

app.post("/api/admin/login",async(req,res)=>{
 const q=await pool.query("SELECT * FROM admins WHERE username=$1",[req.body.username?.trim()]);
 if(!q.rowCount||!(await bcrypt.compare(req.body.password||"",q.rows[0].password_hash))) return res.status(401).json({error:"بيانات الإدارة غير صحيحة"});
 req.session.adminId=q.rows[0].id;res.json({ok:true});
});
app.post("/api/admin/logout",(req,res)=>{req.session.adminId=null;res.json({ok:true})});

app.get("/api/admin/students",adminAuth,async(req,res)=>{
 const q=await pool.query("SELECT id,name,student_no,parent_phone,grade,created_at FROM students ORDER BY id DESC");
 res.json({students:q.rows});
});
app.post("/api/admin/students",adminAuth,async(req,res)=>{
 try{
  const {name,studentNo,parentPhone,password,grade}=req.body;
  if(!name||!studentNo||!parentPhone||!password||!grade)return res.status(400).json({error:"كل البيانات مطلوبة"});
  const hash=await bcrypt.hash(password,12);
  await pool.query("INSERT INTO students(name,student_no,parent_phone,password_hash,grade) VALUES($1,$2,$3,$4,$5)",[name.trim(),studentNo.trim(),parentPhone.trim(),hash,grade]);
  res.json({ok:true});
 }catch(e){res.status(400).json({error:"تعذر إضافة الطالب؛ ربما رقم الطالب مستخدم بالفعل"});}
});
app.delete("/api/admin/students/:id",adminAuth,async(req,res)=>{await pool.query("DELETE FROM students WHERE id=$1",[req.params.id]);res.json({ok:true})});

app.get("/api/admin/lessons",adminAuth,async(req,res)=>{
 const q=await pool.query("SELECT * FROM lessons ORDER BY id DESC");res.json({lessons:q.rows});
});
app.post("/api/admin/lessons",adminAuth,async(req,res)=>{
 const {title,description,grade,videoUrl}=req.body;
 if(!title||!grade)return res.status(400).json({error:"العنوان والصف مطلوبان"});
 await pool.query("INSERT INTO lessons(title,description,grade,video_url) VALUES($1,$2,$3,$4)",[title,description||"",grade,videoUrl||""]);
 res.json({ok:true});
});
app.post("/api/admin/lessons/:id/file",adminAuth,upload.single("file"),async(req,res)=>{
 if(!req.file)return res.status(400).json({error:"لم يتم اختيار ملف"});
 const bucket=process.env.SUPABASE_BUCKET||"lesson-files";
 const safe=req.file.originalname.replace(/[^\w\u0600-\u06FF.\- ]/g,"_");
 const filePath=`lessons/${Date.now()}-${safe}`;
 const up=await supabase.storage.from(bucket).upload(filePath,req.file.buffer,{contentType:req.file.mimetype,upsert:false});
 if(up.error)return res.status(500).json({error:"تعذر رفع الملف. تأكد من إعداد Storage."});
 const pub=supabase.storage.from(bucket).getPublicUrl(filePath);
 await pool.query("UPDATE lessons SET file_url=$1,file_name=$2 WHERE id=$3",[pub.data.publicUrl,req.file.originalname,req.params.id]);
 res.json({ok:true,url:pub.data.publicUrl});
});
app.delete("/api/admin/lessons/:id",adminAuth,async(req,res)=>{await pool.query("DELETE FROM lessons WHERE id=$1",[req.params.id]);res.json({ok:true})});

init().then(()=>app.listen(PORT,()=>console.log("Platform running on port "+PORT))).catch(e=>{console.error(e);process.exit(1)});
