import { useState, useRef, useCallback } from 'react';
import Webcam from 'react-webcam';
import { Camera, Upload, X, RotateCcw } from 'lucide-react';

const videoConstraints = {
  width: 480,
  height: 480,
  facingMode: 'user',
};

export default function PhotoCapture({ onPhotoChange, currentPhoto }) {
  const [mode, setMode] = useState(null);
  const [preview, setPreview] = useState(currentPhoto || null);
  const webcamRef = useRef(null);
  const fileInputRef = useRef(null);

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setPreview(URL.createObjectURL(file));
      onPhotoChange(file);
    }
  };

  const capturePhoto = useCallback(() => {
    const imageSrc = webcamRef.current?.getScreenshot();
    if (imageSrc) {
      setPreview(imageSrc);
      fetch(imageSrc)
        .then((res) => res.blob())
        .then((blob) => {
          const file = new File([blob], `capture_${Date.now()}.jpg`, { type: 'image/jpeg' });
          onPhotoChange(file);
        });
      setMode(null);
    }
  }, [onPhotoChange]);

  const clearPhoto = () => {
    setPreview(null);
    onPhotoChange(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="photo-section">
      <label>Customer Photo</label>
      <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div className="photo-preview">
          {preview ? (
            <img src={preview} alt="Customer" />
          ) : (
            <Camera size={40} color="#64748b" />
          )}
        </div>

        <div>
          {mode === 'webcam' ? (
            <div>
              <div className="webcam-container">
                <Webcam
                  ref={webcamRef}
                  screenshotFormat="image/jpeg"
                  videoConstraints={videoConstraints}
                  width={320}
                  height={240}
                />
              </div>
              <div className="photo-actions" style={{ marginTop: '0.5rem' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={capturePhoto}>
                  <Camera size={16} /> Capture
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMode(null)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="photo-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMode('webcam')}>
                <Camera size={16} /> Use Webcam
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileInputRef.current?.click()}>
                <Upload size={16} /> Upload Photo
              </button>
              {preview && (
                <button type="button" className="btn btn-danger btn-sm" onClick={clearPhoto}>
                  <X size={16} /> Remove
                </button>
              )}
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFileUpload}
          />
        </div>
      </div>
    </div>
  );
}
