import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { UiIcon } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import { createRowKey } from "@/shared/components/motion/row-key";
import { useCopy } from "@/shared/i18n/useCopy";
import { useT } from "@/shared/i18n/useT";
import {
  FILE_RULES,
  acceptAttribute,
  checkFile,
} from "@/shared/validation/file-rules";
import {
  MAX_WARRANTY_IMAGES as MAX_INTAKE_IMAGES,
  MAX_WARRANTY_VIDEOS as MAX_INTAKE_VIDEOS,
  MAX_WARRANTY_VIDEO_DURATION_SECONDS as MAX_INTAKE_VIDEO_DURATION_SECONDS,
  probeVideoDurationSeconds,
} from "@/modules/warranty/components/warranty-attachment-limits";

// Đuôi, MIME, dung lượng và trần số tệp dùng chung với màn chi tiết hồ sơ.
const IMAGE_RULE = FILE_RULES.warrantyImage;
const VIDEO_RULE = FILE_RULES.warrantyVideo;

/** Khóa ổn định theo chính đối tượng File: hai ảnh trùng tên vẫn là hai ô khác nhau. */
const fileRowKeys = new WeakMap<File, string>();
function fileRowKey(file: File): string {
  let key = fileRowKeys.get(file);
  if (!key) {
    key = createRowKey("file");
    fileRowKeys.set(file, key);
  }
  return key;
}

/** Ảnh chưa tải lên máy chủ nên xem trước bằng object URL từ chính File. */
function ImagePreview({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={ref} alt={file.name} />;
}

/** Ảnh và video của máy; tệp chỉ được tải lên sau khi hồ sơ đã tạo. */
export function IntakeMediaTiles({
  imageFiles,
  setImageFiles,
  videoFiles,
  setVideoFiles,
  busy,
}: {
  imageFiles: File[];
  setImageFiles: React.Dispatch<React.SetStateAction<File[]>>;
  videoFiles: File[];
  setVideoFiles: React.Dispatch<React.SetStateAction<File[]>>;
  busy: boolean;
}) {
  const t = useT();
  const copy = useCopy();

  const addImageFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const accepted: File[] = [];
    Array.from(incoming).forEach((file) => {
      // Kiểm đuôi + MIME + dung lượng bằng một luật duy nhất; câu lỗi giữ
      // nguyên chữ của màn tiếp nhận nên chỉ đọc reason để chọn câu.
      const check = checkFile(file, IMAGE_RULE);
      if (!check.ok) {
        toast.error(
          check.reason === "type"
            ? t("warranty.intake.badImageType", { name: file.name })
            : t("warranty.intake.imageTooLarge", { name: file.name }),
        );
        return;
      }
      const slot = imageFiles.length + accepted.length;
      if (slot >= MAX_INTAKE_IMAGES) {
        toast.error(
          t("warranty.intake.tooManyImages", { max: MAX_INTAKE_IMAGES }),
        );
        return;
      }
      accepted.push(file);
    });
    if (accepted.length > 0) {
      setImageFiles((current) =>
        [...current, ...accepted].slice(0, MAX_INTAKE_IMAGES),
      );
    }
  };

  const addVideoFiles = async (incoming: FileList | null) => {
    if (!incoming) return;
    const accepted: File[] = [];
    for (const file of Array.from(incoming)) {
      const check = checkFile(file, VIDEO_RULE);
      if (!check.ok) {
        toast.error(
          check.reason === "type"
            ? t("warranty.intake.badVideoType", { name: file.name })
            : t("warranty.intake.videoTooLarge", { name: file.name }),
        );
        continue;
      }
      if (videoFiles.length + accepted.length >= MAX_INTAKE_VIDEOS) {
        toast.error(
          t("warranty.intake.tooManyVideos", { max: MAX_INTAKE_VIDEOS }),
        );
        continue;
      }
      try {
        const duration = await probeVideoDurationSeconds(file);
        if (duration > MAX_INTAKE_VIDEO_DURATION_SECONDS) {
          toast.error(t("warranty.intake.videoTooLong", { name: file.name }));
          continue;
        }
      } catch {
        toast.error(t("warranty.intake.videoUnreadable", { name: file.name }));
        continue;
      }
      accepted.push(file);
    }
    if (accepted.length > 0) {
      setVideoFiles((current) =>
        [...current, ...accepted].slice(0, MAX_INTAKE_VIDEOS),
      );
    }
  };

  const remove = (files: File[], file: File) =>
    files.filter((current) => current !== file);

  return (
    <div className="hn-wi-media">
      {imageFiles.map((file) => (
        <div key={fileRowKey(file)} className="hn-wi-tile" title={file.name}>
          <ImagePreview file={file} />
          <ActionIconButton
            kind="delete"
            disabled={busy}
            onClick={() => setImageFiles((files) => remove(files, file))}
          />
        </div>
      ))}
      {imageFiles.length < MAX_INTAKE_IMAGES ? (
        <label className="hn-wi-tile is-add">
          <UiIcon name="camera" />
          {copy("Thêm ảnh", "Add photos")}
          <small>
            {imageFiles.length}/{MAX_INTAKE_IMAGES}
          </small>
          <input
            type="file"
            accept={acceptAttribute(IMAGE_RULE)}
            multiple
            disabled={busy}
            onChange={(event) => {
              addImageFiles(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
      ) : null}
      {videoFiles.map((file) => (
        <div
          key={fileRowKey(file)}
          className="hn-wi-tile is-wide"
          title={file.name}
        >
          <UiIcon name="video-camera" />
          <span>{file.name}</span>
          <ActionIconButton
            kind="delete"
            disabled={busy}
            onClick={() => setVideoFiles((files) => remove(files, file))}
          />
        </div>
      ))}
      {videoFiles.length < MAX_INTAKE_VIDEOS ? (
        <label
          className="hn-wi-tile is-add is-wide"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void addVideoFiles(event.dataTransfer.files);
          }}
        >
          <UiIcon name="video-camera" />
          {copy("Thêm video", "Add a video")}
          <small>
            {`${videoFiles.length}/${MAX_INTAKE_VIDEOS}, ${copy(
              `tối đa ${MAX_INTAKE_VIDEO_DURATION_SECONDS / 60} phút`,
              `up to ${MAX_INTAKE_VIDEO_DURATION_SECONDS / 60} minutes`,
            )}`}
          </small>
          <input
            type="file"
            accept={acceptAttribute(VIDEO_RULE)}
            multiple
            disabled={busy}
            onChange={(event) => {
              void addVideoFiles(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
      ) : null}
    </div>
  );
}
