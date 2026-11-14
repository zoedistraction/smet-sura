# SMET-SURA

สตูดิโอภาพอัจฉริยะ: ลบพื้นหลังด้วย AI, สติกเกอร์, แปลงไฟล์ PDF/รูป, QR Generator, มินิเกม
ทุกอย่างทำงานในเบราว์เซอร์ ไม่ต้องมีเซิร์ฟเวอร์ backend

## รันในเครื่อง

```bash
npm install
npm run dev
```
เปิด http://localhost:5173

## ใส่รูปสมาชิก

การ์ดสมาชิกเป็นตัวสูทที่วาดไว้แล้ว ใส่แค่ **รูปหน้า** ก็พอ

1. ลบพื้นหลังรูปหน้า (เห็นถึงคอหรือไหล่) ในหน้า "ลบพื้นหลังภาพ" ของเว็บนี้ เลือกโมเดลภาพบุคคล แล้วดาวน์โหลด PNG
2. วางไฟล์ไว้ที่ `public/team/` เช่น `public/team/face1.png`
3. แก้ `src/team.js` ในตัวแปร `MEMBERS`: ชื่อ ชื่อเล่น ตำแหน่ง และ `face: "/team/face1.png"`

เว็บจะหาหัวกับคอให้อัตโนมัติ ตัดไหล่/เสื้อเดิมออก และซ่อนคอใต้ปกเสื้อ ถ้ายังไม่พอดีปรับ `fit` (`scale`, `x`, `y`) ได้

## Deploy ขึ้น Firebase Hosting

1. สร้างโปรเจกต์ที่ https://console.firebase.google.com (เช่นชื่อ `smet-sura`)
2. ในโฟลเดอร์นี้:

```bash
npx firebase-tools login
npx firebase-tools use --add
npm run deploy
```

เว็บจะอยู่ที่ `https://<project-id>.web.app`

## ระบบลบพื้นหลัง

ใช้โมเดลจากคลังของแอป [ImageToolbox](https://github.com/T8RIN/ImageToolbox) (`huggingface.co/T8RIN/imagetoolbox-models`) รันด้วย ONNX Runtime Web ใน Web Worker (หน้าเว็บไม่ค้าง)

| โมเดล | ใช้กับ | ขนาด | ประมวลผลที่ |
|---|---|---|---|
| MODNet portrait matting | ภาพบุคคล เส้นผม (ค่าเริ่มต้น) | 26 MB | การ์ดจอ (WebGPU) ถ้ามี ไม่งั้น CPU |
| ISNet general | สิ่งของ สัตว์ อาหาร | 179 MB | CPU หลายเธรด |

- ดาวน์โหลดโมเดลครั้งแรกครั้งเดียว แล้วเก็บใน Cache ของเบราว์เซอร์ **ควรเปิดเว็บลองใช้ทั้ง 2 โมเดลก่อนนำเสนอ**
- ISNet ต้องลบค่า 0.5 จากพิกเซลก่อนเข้าโมเดล (ImageToolbox ไม่ได้ทำ) ไม่งั้นตัววัตถุจะโปร่งแสงบางส่วน
- BiRefNet / InSPyReNet ของ ImageToolbox ใหญ่เกินกว่าที่เบราว์เซอร์จะรันได้ (หน่วยความจำไม่พอ)
- ไฟล์ `public/ort/` คือ runtime ของ ONNX (คัดลอกจาก `node_modules/onnxruntime-web/dist`) ต้องอยู่โดเมนเดียวกับเว็บเพื่อให้ใช้หลายเธรดได้
- `firebase.json` และ `vite.config.js` ตั้ง header COOP/COEP ไว้แล้ว (จำเป็นสำหรับหลายเธรด)

## โครงสร้าง

```
index.html            โครงหน้าเว็บทั้งหมด
src/style.css         ธีม สี แอนิเมชัน (แก้สีได้ที่ :root ด้านบนสุด)
src/main.js           intro, smooth scroll, scroll animation, สลับธีม
src/fx/               พื้นหลังออโรร่า (WebGL), cursor, magnetic, tilt
src/tools/removebg.js ลบพื้นหลัง + แปรง + สติกเกอร์ + เปลี่ยนพื้นหลัง
src/tools/segment.js  ส่งภาพเข้า worker + ลบจุดรบกวน
src/tools/bg-worker.js โหลด/แคชโมเดล + รัน ONNX
src/tools/converter.js แปลง PDF ↔ รูป, เปลี่ยนสกุลรูป
src/tools/qr.js       QR Generator
src/tools/game.js     เกม Formula Catch
src/team.js           ข้อมูลสมาชิก + แถบเลื่อน
```
