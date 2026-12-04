import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { Box, Button, Flex, Progress, Text } from "@radix-ui/themes";
import { isNativeApp } from "../../lib/platform";
import {
  IMAGE_TYPES,
  VIDEO_TYPES,
  isVideoUrl,
  uploadFile,
  validateMediaFile,
} from "../../lib/upload";
import styles from "./MediaUpload.module.css";

interface MediaUploadProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  placeholder?: string;
  acceptVideo?: boolean;
  /** Told when an upload starts and ends, e.g. to hold a form's submit. */
  onUploadingChange?: (uploading: boolean) => void;
}

export function MediaUpload({
  label,
  value,
  onChange,
  placeholder,
  acceptVideo = true,
  onUploadingChange,
}: MediaUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    url: string;
    video: boolean;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const isUploading = progress !== null;
  // Browsers offer the camera from the file picker. The Android app's
  // picker only has files, so the apps get their own camera buttons.
  const inApp = isNativeApp();

  // Free the local preview when it's replaced or the component unmounts.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const handleUpload = async (file: File) => {
    const problem = validateMediaFile(file, acceptVideo);
    if (problem) {
      setError(problem);
      return;
    }

    setError(null);
    setProgress(0);
    onUploadingChange?.(true);
    setPreview({
      url: URL.createObjectURL(file),
      video: VIDEO_TYPES.includes(file.type),
    });

    try {
      const url = await uploadFile(file, setProgress);
      onChange(url);
    } catch {
      setError(
        "Oups, l'envoi n'a pas marché. Vérifie la connexion et réessaie !",
      );
      setPreview(null);
    } finally {
      setProgress(null);
      onUploadingChange?.(false);
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && !isUploading) handleUpload(file);
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleUpload(file);
    // Reset so the same file can be picked again
    e.target.value = "";
  };

  const openPicker = () => fileInputRef.current?.click();

  const handleRemove = () => {
    onChange("");
    setPreview(null);
    setError(null);
  };

  const displayUrl = preview?.url ?? value;
  const showAsVideo = preview ? preview.video : isVideoUrl(value);
  const accept = (
    acceptVideo ? [...IMAGE_TYPES, ...VIDEO_TYPES] : IMAGE_TYPES
  ).join(",");
  const formatHint = acceptVideo
    ? "Photo ou vidéo (200 Mo max). Une vidéo courte suffit !"
    : "JPEG, PNG, GIF ou WebP";

  return (
    <Box>
      <Text as="label" size="2" weight="bold" className={styles.label}>
        {label}
      </Text>

      {displayUrl ? (
        <Box>
          <Box className={styles.previewContainer}>
            {showAsVideo ? (
              <video
                src={displayUrl}
                className={styles.preview}
                controls
                playsInline
                preload="metadata"
              />
            ) : (
              <img src={displayUrl} alt="Aperçu" className={styles.preview} />
            )}
          </Box>
          {isUploading ? (
            <Box mt="2" aria-live="polite">
              <Progress value={Math.round(progress * 100)} size="2" />
              <Text size="1" color="gray">
                Envoi en cours... {Math.round(progress * 100)} %
              </Text>
            </Box>
          ) : (
            <Flex gap="2" mt="2">
              <Button
                type="button"
                size="2"
                variant="soft"
                onClick={openPicker}
              >
                🔄 Changer
              </Button>
              <Button
                type="button"
                size="2"
                variant="soft"
                color="red"
                onClick={handleRemove}
              >
                🗑️ Enlever
              </Button>
            </Flex>
          )}
        </Box>
      ) : (
        <Box
          className={`${styles.dropZone} ${isDragging ? styles.dragging : ""}`}
          onDragEnter={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={openPicker}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") openPicker();
          }}
        >
          <Flex direction="column" align="center" gap="2">
            <Text size="4" className={styles.icon}>
              {acceptVideo ? "📷🎬" : "📷"}
            </Text>
            <Text size="2" color="gray">
              {placeholder ||
                (acceptVideo
                  ? "Touche ici pour choisir une photo ou une vidéo"
                  : "Touche ici pour choisir une image")}
            </Text>
            <Text size="1" color="gray">
              {formatHint}
            </Text>
          </Flex>
        </Box>
      )}

      {inApp && !displayUrl && (
        <Flex gap="2" mt="2" wrap="wrap">
          <Button
            type="button"
            size="3"
            variant="soft"
            className={styles.captureButton}
            onClick={() => photoInputRef.current?.click()}
          >
            📸 Prendre une photo
          </Button>
          {acceptVideo && (
            <Button
              type="button"
              size="3"
              variant="soft"
              className={styles.captureButton}
              onClick={() => videoInputRef.current?.click()}
            >
              🎬 Filmer
            </Button>
          )}
        </Flex>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        onChange={handleFileSelect}
        className={styles.hiddenInput}
      />
      {inApp && (
        // The apps open the camera for these: `capture` with exactly
        // image/* or video/*.
        <>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileSelect}
            className={styles.hiddenInput}
            data-testid="take-photo"
          />
          {acceptVideo && (
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              capture="environment"
              onChange={handleFileSelect}
              className={styles.hiddenInput}
              data-testid="take-video"
            />
          )}
        </>
      )}

      {error && (
        <Text size="2" color="red" className={styles.error} role="alert">
          {error}
        </Text>
      )}
    </Box>
  );
}
