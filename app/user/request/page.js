'use client';
import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { requestAPI } from '@/lib/api';
import { uploadRescueImage, deleteRescueImage } from '@/lib/cloudinary';
import toast from 'react-hot-toast';
import { ThemeToggle } from '@/components/ThemeToggle';

const REQUEST_TYPES = [
  { value: 'animal_rescue', label: '🐾 Animal Rescue', desc: 'Animal stuck or in danger' },
  { value: 'injured_animal', label: '🩹 Injured Animal', desc: 'Animal needs medical attention' },
  { value: 'stray_animal', label: '🐕 Stray Animal', desc: 'Lost or stray animal' },
  { value: 'wildlife', label: '🐯 Wildlife', desc: 'Wild animal sighting or danger' },
  { value: 'other', label: '❓ Other', desc: 'Other emergency situation' },
];

const MAX_IMAGES = 5;

export default function RequestPage() {
  const [step, setStep] = useState(1); // 1: Type, 2: Details+Images, 3: Location
  const [form, setForm] = useState({
    type: '',
    animalType: '',
    description: '',
    userLocation: { lat: null, lng: null, address: '' },
    photos: [], // Array of { url, deleteToken }
  });

  // Image state
  const [imagePreviews, setImagePreviews] = useState([]); // Firebase URLs for preview
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  const [locLoading, setLocLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();

  // ── Image Handling ──────────────────────────────────────────────
  const handleImageSelect = async (e) => {
    const selected = Array.from(e.target.files || []);
    const remaining = MAX_IMAGES - form.photos.length;
    if (remaining <= 0) {
      toast.error(`Maximum ${MAX_IMAGES} images allowed`);
      return;
    }
    const toAdd = selected.slice(0, remaining);
    const invalid = toAdd.filter(f => !f.type.startsWith('image/'));
    if (invalid.length > 0) {
      toast.error('Only image files are allowed');
      return;
    }

    setUploading(true);
    toast.loading('Uploading images...', { id: 'upload' });

    try {
      const newPhotos = [];
      for (const file of toAdd) {
        const result = await uploadRescueImage(file);
        newPhotos.push(result);
      }
      
      setForm(prev => ({ ...prev, photos: [...prev.photos, ...newPhotos] }));
      setImagePreviews(prev => [...prev, ...newPhotos.map(p => p.url)]);
      toast.success('Images uploaded!', { id: 'upload' });
    } catch (err) {
      toast.error('Failed to upload some images', { id: 'upload' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const removeImage = async (index) => {
    const photoToRemove = form.photos[index];
    
    // Optimistically remove from UI
    setImagePreviews(prev => prev.filter((_, i) => i !== index));
    setForm(prev => ({ ...prev, photos: prev.photos.filter((_, i) => i !== index) }));
    
    // Delete from Cloudinary using token
    if (photoToRemove?.deleteToken) {
      await deleteRescueImage(photoToRemove.deleteToken);
    }
  };

  // ── Location ────────────────────────────────────────────────────
  const getLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation not supported on this device');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm(f => ({
          ...f,
          userLocation: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            address: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`,
          },
        }));
        setLocLoading(false);
        toast.success('Location captured!');
      },
      () => {
        toast.error('Could not get location. Please enable GPS.');
        setLocLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // ── Submit ──────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!form.userLocation.lat) {
      toast.error('Please capture your location first');
      return;
    }
    try {
      setSubmitting(true);
      // Map photos to only URLs for the backend
      const payload = { 
        ...form, 
        photos: form.photos.map(p => p.url) 
      };
      const { data } = await requestAPI.create(payload);
      toast.success('🚨 Rescue request sent! ERF team will respond shortly.');
      router.replace(`/user/track/${data.data._id}`);
    } catch (err) {
      toast.error(err.message || err.response?.data?.message || 'Failed to send request');
      setUploading(false);
    } finally {
      setSubmitting(false);
    }
  };

  const isSubmitting = submitting || uploading;

  return (
    <div className="min-h-screen bg-background transition-colors duration-300 pb-12">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4 sticky top-0 z-10 glass flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => step > 1 ? setStep(s => s - 1) : router.back()}
            className="text-muted-foreground hover:text-foreground text-xl"
          >
            ←
          </button>
          <div>
            <h1 className="text-sm font-bold text-foreground">Request Rescue</h1>
            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">Step {step} of 3</p>
          </div>
        </div>
        <ThemeToggle />
      </div>

      {/* Progress Bar */}
      <div className="h-1 bg-secondary">
        <div className="h-full bg-primary transition-all duration-500" style={{ width: `${(step / 3) * 100}%` }} />
      </div>

      <div className="px-4 pt-8 max-w-lg mx-auto space-y-6">

        {/* ── Step 1: Type ── */}
        {step === 1 && (
          <div className="space-y-6">
            <h2 className="text-foreground font-black text-xl tracking-tight leading-none">What kind of help do you need?</h2>
            <div className="space-y-3">
              {REQUEST_TYPES.map((type) => (
                <button
                  key={type.value}
                  onClick={() => { setForm(f => ({ ...f, type: type.value })); setStep(2); }}
                  className="w-full flex items-center gap-4 p-5 bg-card hover:bg-secondary/50 border border-border hover:border-primary/50 rounded-2xl transition-all text-left group shadow-sm active:scale-[0.98]"
                >
                  <span className="text-4xl group-hover:scale-110 transition-transform duration-300">{type.label.split(' ')[0]}</span>
                  <div>
                    <p className="text-foreground font-bold text-sm">{type.label.split(' ').slice(1).join(' ')}</p>
                    <p className="text-muted-foreground text-xs mt-0.5">{type.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── Step 2: Description + Images ── */}
        {step === 2 && (
          <div className="space-y-6">
            <h2 className="text-foreground font-black text-xl tracking-tight leading-none">Describe the situation</h2>

            {/* Animal Type */}
            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Animal Species / Type</p>
              <input
                type="text"
                value={form.animalType}
                onChange={(e) => setForm(f => ({ ...f, animalType: e.target.value }))}
                placeholder="e.g. Dog, Cat, Cow, Monkey..."
                className="w-full p-4 bg-card border border-border focus:border-primary/50 rounded-2xl outline-none transition-all font-medium text-sm text-foreground"
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <textarea
                value={form.description}
                onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="e.g. A dog is stuck in a drain near the park, it looks injured..."
                rows={5}
                maxLength={500}
                className="w-full px-5 py-4 bg-card border border-border rounded-2xl text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all resize-none shadow-sm"
              />
              <div className="flex justify-between px-1">
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">Provide as much detail as possible</p>
                <p className="text-[10px] text-muted-foreground font-bold">{form.description.length}/500</p>
              </div>
            </div>

            {/* Image Upload */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-foreground font-black text-sm uppercase tracking-widest">📸 Photos <span className="text-muted-foreground font-medium normal-case">(optional)</span></p>
                <span className="text-[10px] text-muted-foreground font-bold bg-secondary px-2 py-0.5 rounded-full border border-border">
                  {form.photos.length}/{MAX_IMAGES}
                </span>
              </div>

              {/* Preview Grid */}
              {imagePreviews.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {imagePreviews.map((src, i) => (
                    <div key={i} className="relative group aspect-square rounded-xl overflow-hidden border border-border shadow-sm">
                      <img src={src} alt={`Preview ${i + 1}`} className="w-full h-full object-cover" />
                      <button
                        onClick={() => removeImage(i)}
                        className="absolute top-1 right-1 w-5 h-5 bg-black/70 text-white rounded-full text-[10px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        ✕
                      </button>
                      <div className="absolute bottom-0 left-0 right-0 bg-black/40 py-0.5">
                        <p className="text-[8px] text-white/80 text-center font-bold uppercase tracking-wider">WebP</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Upload Button */}
              {form.photos.length < MAX_IMAGES && (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="w-full py-4 border-2 border-dashed border-border hover:border-primary/50 bg-card hover:bg-secondary/30 rounded-2xl flex flex-col items-center justify-center gap-2 transition-all active:scale-[0.98] group disabled:opacity-50"
                >
                  <span className="text-3xl group-hover:scale-110 transition-transform">
                    {uploading ? <span className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin inline-block" /> : '📷'}
                  </span>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    {uploading ? 'Uploading...' : form.photos.length === 0 ? 'Add Photos' : `Add More (${MAX_IMAGES - form.photos.length} left)`}
                  </p>
                  <p className="text-[9px] text-muted-foreground/50 font-bold">Auto-compressed & saved as WebP</p>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleImageSelect}
              />
            </div>

            <button
              disabled={form.description.trim().length < 10 || uploading}
              onClick={() => setStep(3)}
              className="w-full py-4 bg-primary hover:bg-primary/90 disabled:opacity-40 text-primary-foreground font-black rounded-2xl shadow-lg shadow-primary/20 transition-all uppercase tracking-widest text-xs active:scale-[0.98]"
            >
              Continue to Location →
            </button>
          </div>
        )}

        {/* ── Step 3: Location + Submit ── */}
        {step === 3 && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h2 className="text-foreground font-black text-xl tracking-tight leading-none">Share your location</h2>
              <p className="text-muted-foreground text-xs font-medium">We need your GPS location to dispatch the ERF team.</p>
            </div>

            <button
              onClick={getLocation}
              disabled={locLoading}
              className="w-full py-5 bg-card hover:bg-secondary/50 border border-border hover:border-primary/40 text-foreground font-black rounded-2xl transition-all flex items-center justify-center gap-3 shadow-md active:scale-[0.98]"
            >
              {locLoading ? (
                <>
                  <span className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs uppercase tracking-widest">Acquiring Satellites...</span>
                </>
              ) : (
                <span className="flex items-center gap-2">
                  <span className="text-xl">📍</span>
                  <span className="text-xs uppercase tracking-widest">{form.userLocation.lat ? 'Recapture Location' : 'Capture My Position'}</span>
                </span>
              )}
            </button>

            {form.userLocation.lat && (
              <div className="bg-green-500/5 border border-green-500/20 rounded-2xl p-4">
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                  <p className="text-green-500 font-black text-[10px] uppercase tracking-widest">Signal Locked</p>
                </div>
                <p className="text-muted-foreground text-[11px] font-bold">
                  LAT: {form.userLocation.lat.toFixed(6)} | LNG: {form.userLocation.lng.toFixed(6)}
                </p>
              </div>
            )}

            {/* Summary Card */}
            <div className="bg-secondary/30 rounded-2xl p-5 border border-border space-y-4">
              <h3 className="text-foreground font-black text-[10px] uppercase tracking-widest border-b border-border pb-2">Request Overview</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Emergency Type</p>
                  <p className="text-sm font-bold text-foreground capitalize mt-0.5">{form.type?.replace(/_/g, ' ')}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Animal Species</p>
                  <p className="text-sm font-bold text-foreground capitalize mt-0.5">{form.animalType || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Photos</p>
                  <p className="text-sm font-bold text-foreground mt-0.5">{form.photos.length > 0 ? `${form.photos.length} selected` : 'None'}</p>
                </div>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Mission Details</p>
                <p className="text-sm font-medium text-foreground line-clamp-3 leading-snug mt-0.5">{form.description}</p>
              </div>
            </div>


            {/* Submit Button */}
            <button
              onClick={handleSubmit}
              disabled={!form.userLocation.lat || isSubmitting}
              className="w-full py-5 bg-destructive text-white font-black rounded-2xl shadow-2xl shadow-destructive/20 hover:opacity-90 active:scale-[0.98] disabled:opacity-40 transition-all text-sm uppercase tracking-[0.2em]"
            >
              {isSubmitting ? (
                <span className="flex items-center justify-center gap-3">
                  <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  TRANSMITTING...
                </span>
              ) : '🚀 SEND RESCUE SIGNAL'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
