import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'
import sharp from 'sharp'
import { getSessionUser, unauthorized, badRequest } from '@/lib/auth'

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_SIZE = 5 * 1024 * 1024 // 5MB

export async function POST(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const formData = await req.formData()
    const file = formData.get('file')
    if (!(file instanceof File)) return badRequest('Thiếu tệp ảnh')
    if (!ALLOWED.includes(file.type)) return badRequest('Định dạng ảnh không hỗ trợ (chấp nhận JPG, PNG, WebP, GIF)')
    if (file.size > MAX_SIZE) return badRequest('Ảnh vượt quá 5MB')

    const buffer = Buffer.from(await file.arrayBuffer())
    const id = randomUUID().replace(/-/g, '').slice(0, 16)

    const uploadsDir = path.join(process.cwd(), 'public', 'uploads')
    await mkdir(uploadsDir, { recursive: true })

    let url: string
    if (file.type === 'image/gif') {
      // Giữ nguyên GIF để bảo toàn animation
      const filename = `img_${id}.gif`
      await writeFile(path.join(uploadsDir, filename), buffer)
      url = `/uploads/${filename}`
    } else {
      const filename = `img_${id}.jpg`
      // Resize + nén để render mượt
      await sharp(buffer)
        .rotate()
        .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80, progressive: true })
        .toFile(path.join(uploadsDir, filename))
      url = `/uploads/${filename}`
    }

    return NextResponse.json({ url })
  } catch (e) {
    console.error('upload error', e)
    return NextResponse.json({ error: 'Tải ảnh thất bại' }, { status: 500 })
  }
}
