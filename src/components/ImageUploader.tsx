import { AlertCircle, Upload, X } from 'lucide-react';
import { type ChangeEvent, type DragEvent, useRef, useState } from 'react';
import { MAX_IMAGE_BYTES } from '@/src/types/ticket';
import { formatBytes } from '@/src/utils/format';

interface ImageUploaderProps {
  value?: string;
  fileName?: string;
  fileSize?: number;
  onChange: (image?: string, fileName?: string, fileSize?: number) => void;
  disabled?: boolean;
}

export function ImageUploader({
  value,
  fileName,
  fileSize,
  onChange,
  disabled = false,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = (file: File | undefined) => {
    setError(null);
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (PNG, JPG, WebP, or GIF).');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setError(
        `Image is ${formatBytes(file.size)}. Maximum allowed size is 500 KB.`,
      );
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange(reader.result, file.name, file.size);
      } else {
        setError('Could not read the selected image. Please try another file.');
      }
      if (inputRef.current) inputRef.current.value = '';
    };
    reader.onerror = () => {
      setError('Could not read the selected image. Please try another file.');
      if (inputRef.current) inputRef.current.value = '';
    };
    reader.readAsDataURL(file);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleFile(event.target.files?.[0]);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    handleFile(event.dataTransfer.files?.[0]);
  };

  const handleRemove = () => {
    setError(null);
    onChange(undefined, undefined, undefined);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor="ticket-proof-upload"
          className="text-sm font-medium text-[#111827]"
        >
          Proof of issue <span className="font-normal text-[#6B7280]">(optional)</span>
        </label>
        <span className="text-xs text-[#6B7280] tabular-nums">
          One image, up to 500 KB
        </span>
      </div>

      <input
        ref={inputRef}
        id="ticket-proof-upload"
        type="file"
        accept="image/*"
        onChange={handleInputChange}
        disabled={disabled}
        className="sr-only"
      />

      {value ? (
        <div className="flex items-center justify-between gap-4 border border-[#E2E5EB] bg-[#F9FAFB] p-3 rounded-lg">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={value}
              alt={fileName ? `Attached proof: ${fileName}` : 'Attached proof of issue'}
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 rounded-md border border-[#E2E5EB] object-cover bg-white"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#111827]">
                {fileName || 'Attached image'}
              </p>
              <p className="text-xs text-[#6B7280] tabular-nums">
                {fileSize ? formatBytes(fileSize) : 'Stored with ticket'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={disabled}
              className="px-3 py-1.5 text-xs font-medium text-[#374151] border border-[#CBD1DC] bg-white rounded-md hover:bg-[#F3F4F6] transition-colors cursor-pointer disabled:opacity-50"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={handleRemove}
              disabled={disabled}
              aria-label="Remove attached image"
              className="p-2 text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col sm:flex-row items-center justify-between gap-3 border border-dashed rounded-lg px-4 py-4 transition-colors ${
            isDragging
              ? 'border-[#1E40AF] bg-[#EFF4FF]'
              : 'border-[#CBD1DC] bg-[#F9FAFB] hover:border-[#9CA3AF]'
          }`}
        >
          <div className="flex items-center gap-3 text-center sm:text-left">
            <Upload className="h-4 w-4 text-[#6B7280] shrink-0 hidden sm:block" />
            <div>
              <p className="text-sm text-[#374151]">
                Attach a screenshot or photo of the issue
              </p>
              <p className="text-xs text-[#6B7280]">
                PNG, JPG, WebP, or GIF · stored with your ticket
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
            className="w-full sm:w-auto px-4 py-2 text-xs font-medium text-[#111827] bg-white border border-[#CBD1DC] rounded-md hover:bg-[#F3F4F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 min-h-[40px]"
          >
            Choose image
          </button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 text-xs text-[#B91C1C] font-medium pt-0.5"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
