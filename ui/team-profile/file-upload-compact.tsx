"use client"

import {
  formatBytes,
  useFileUpload,
  type FileMetadata,
  type FileWithPreview,
} from "./hooks/use-file-upload"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "./vendor/reui/alert"

import { cn } from "cn"
import { Button } from "./vendor/reui/button"
import { CircleAlertIcon, FileIcon, PlusIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"

interface FileUploadCompactProps {
  maxFiles?: number
  maxSize?: number
  accept?: string
  multiple?: boolean
  className?: string
  initialFiles?: FileWithPreview[]
  onFilesChange?: (files: FileWithPreview[]) => void
  buttonLabel?: string
  emptyLabel?: string
  errorTitle?: string
  showCount?: boolean
  controls?: ReactNode
  disabled?: boolean
  renderFiles?: (files: FileWithPreview[], remove: (id: string) => void) => ReactNode
}

export function FileUploadCompact({
  maxFiles = 3,
  maxSize = 2 * 1024 * 1024,
  accept = "image/*",
  multiple = true,
  className,
  initialFiles,
  onFilesChange,
  buttonLabel = "Add files",
  emptyLabel,
  errorTitle = "File upload error(s)",
  showCount = true,
  controls,
  disabled = false,
  renderFiles,
}: FileUploadCompactProps) {
  const [
    { files, isDragging, errors },
    {
      removeFile,
      handleDragEnter,
      handleDragLeave,
      handleDragOver,
      handleDrop,
      openFileDialog,
      getInputProps,
    },
  ] = useFileUpload({
    maxFiles,
    maxSize,
    accept,
    multiple,
    initialFiles,
    onFilesChange,
  })

  const isImage = (file: File | FileMetadata) => {
    const type = file instanceof File ? file.type : file.type
    return type.startsWith("image/")
  }

  return (
    <div className={cn("w-full max-w-lg", className)}>
      <div
        className={cn(
          "border-border rounded-lg flex items-center gap-3 border border-dashed p-4 transition-colors",
          isDragging
            ? "border-primary bg-primary/5"
            : "border-muted-foreground/25 hover:border-muted-foreground/50"
        )}
        onDragEnter={disabled ? undefined : handleDragEnter}
        onDragLeave={disabled ? undefined : handleDragLeave}
        onDragOver={disabled ? event => event.preventDefault() : handleDragOver}
        onDrop={disabled ? event => event.preventDefault() : handleDrop}
      >
        <input {...getInputProps()} className="sr-only" disabled={disabled} />

        <Button
          type="button"
          disabled={disabled}
          onClick={openFileDialog}
          size="sm"
          className={cn(isDragging && "animate-bounce")}
        >
          <PlusIcon className="h-4 w-4" />
          {buttonLabel}
        </Button>

        <div className="flex flex-1 items-center gap-2">
          {files.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {emptyLabel ?? `Drop files here or click to browse (max ${maxFiles} files)`}
            </p>
          ) : renderFiles ? null : (
            files.map((fileItem) => (
              <div key={fileItem.id} className="group/item relative shrink-0">
                {isImage(fileItem.file) && fileItem.preview ? (
                  <img
                    src={fileItem.preview}
                    alt={fileItem.file.name}
                    className="h-12 w-12 rounded-lg border object-cover"
                    title={`${fileItem.file.name} (${formatBytes(fileItem.file.size)})`}
                  />
                ) : (
                  <div
                    className="bg-muted flex h-12 w-12 items-center justify-center rounded-lg border"
                    title={`${fileItem.file.name} (${formatBytes(fileItem.file.size)})`}
                  >
                    <FileIcon className="text-muted-foreground h-5 w-5" />
                  </div>
                )}

                <Button
                  type="button"
                  onClick={() => removeFile(fileItem.id)}
                  variant="outline"
                  size="icon"
                  aria-label={`Quitar ${fileItem.file.name}`}
                  className="absolute -end-2 -top-2 size-5 rounded-full opacity-0 shadow-md transition-opacity group-hover/item:opacity-100 focus-visible:opacity-100"
                >
                  <XIcon className="size-3" />
                </Button>
              </div>
            ))
          )}
        </div>

        {controls}

        {showCount && files.length > 0 && (
          <div className="text-muted-foreground shrink-0 text-xs">
            {files.length}/{maxFiles}
          </div>
        )}
      </div>
      {renderFiles?.(files, removeFile)}

      {errors.length > 0 && (
        <Alert variant="destructive" className="mt-5">
          <CircleAlertIcon />
          <AlertTitle>{errorTitle}</AlertTitle>
          <AlertDescription>
            {errors.map((error, index) => (
              <p key={index} className="last:mb-0">
                {error}
              </p>
            ))}
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}
