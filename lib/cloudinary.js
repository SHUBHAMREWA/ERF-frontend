import axios from 'axios';

/**
 * Compress an image File and convert to WebP using Canvas API.
 * @param {File} file - Original image file
 * @param {number} maxWidth - Max width in px (default 1280)
 * @param {number} quality  - WebP quality 0-1 (default 0.75)
 * @returns {Promise<Blob>} - Compressed WebP blob
 */
export async function compressToWebP(file, maxWidth = 1280, quality = 0.75) {
  console.log('🔄 Compressing image:', file.name);
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    
    const timeout = setTimeout(() => {
      URL.revokeObjectURL(url);
      reject(new Error('Compression timeout (10s)'));
    }, 10000);

    img.onload = () => {
      clearTimeout(timeout);
      URL.revokeObjectURL(url);
      console.log('✅ Image loaded, starting canvas compression...');
      let { width, height } = img;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('Canvas toBlob failed'));
          console.log('✅ Compression complete (WebP)');
          resolve(blob);
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      clearTimeout(timeout);
      URL.revokeObjectURL(url);
      console.error('❌ Failed to load image for compression');
      reject(new Error('Failed to load image'));
    };
    img.src = url;
  });
}

/**
 * Upload a single image to Cloudinary and return URL + delete_token.
 * @param {File} file - Original image file
 * @returns {Promise<{url: string, deleteToken: string}>}
 */
export async function uploadRescueImage(file) {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

  if (!cloudName || !uploadPreset) {
    throw new Error('Cloudinary config missing. Please add NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME and NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET to .env.local');
  }

  // 1. Compress to WebP
  const webpBlob = await compressToWebP(file);

  // 2. Prepare FormData
  const formData = new FormData();
  formData.append('file', webpBlob, `${Date.now()}.webp`);
  formData.append('upload_preset', uploadPreset);
  formData.append('folder', 'rescue-requests');

  console.log('📤 Uploading to Cloudinary...');

  // 3. Post to Cloudinary
  const response = await axios.post(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    formData
  );

  console.log('✅ Cloudinary Response:', response.data);
  
  if (!response.data.delete_token) {
    console.warn('⚠️ No delete_token returned! Check if preset allows deletion.');
  }

  return {
    url: response.data.secure_url,
    deleteToken: response.data.delete_token
  };
}

/**
 * Delete an image using its delete_token (valid for 10 minutes after upload).
 */
export async function deleteRescueImage(deleteToken) {
  if (!deleteToken) {
    console.error('❌ Cannot delete: No deleteToken provided');
    return;
  }
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  
  try {
    console.log('🗑️ Attempting Cloudinary delete with token:', deleteToken);
    const res = await axios.post(`https://api.cloudinary.com/v1_1/${cloudName}/delete_by_token`, {
      token: deleteToken
    });
    console.log('✅ Cloudinary delete success:', res.data);
  } catch (err) {
    console.error('❌ Cloudinary delete failed:', err.response?.data || err.message);
  }
}
