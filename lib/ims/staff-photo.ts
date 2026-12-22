export const STAFF_PHOTO_BUCKET = "staff-applications";

export const STAFF_PHOTO_WRITE_ROLES = new Set([
  "director_of_administration",
  "human_resources",
  "general_manager"
]);

export const STAFF_PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};

export const STAFF_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export function staffPhotoPath(staffId: string, extension: string) {
  return `staff-photos/${staffId}/${Date.now()}-portrait.${extension}`;
}
