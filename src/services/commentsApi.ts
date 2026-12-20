// Real-Time Public Comment/Review System for Character Hub
import {
  collection,
  onSnapshot,
  addDoc,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  increment,
  deleteDoc,
  getCountFromServer,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getDeviceFingerprint } from '../utils/fingerprint';
import { ADMIN_EMAIL, isUserAdmin } from '../context/AuthContext';

export const ADMIN_DISPLAY_NAME = 'Mộng chè';
const MAX_COMMENT_IMAGE_LENGTH = 480000;

export interface CharacterComment {
  id: string;
  characterId: string;
  userName: string;
  commentText: string;
  createdAt: number;
  parentId?: string | null;
  replyToUserName?: string | null;
  isAdmin?: boolean;
  imageUrl?: string | null;
}

const RATE_LIMIT_KEY = 'roblox_rp_last_comment_time';
const RATE_LIMIT_MS = 5000; // 5 seconds

// Get seconds remaining until next post allowed
export function getCommentRateLimitRemaining(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    if (!raw) return 0;
    const lastTime = parseInt(raw, 10);
    if (isNaN(lastTime)) return 0;
    const diff = Date.now() - lastTime;
    if (diff < RATE_LIMIT_MS) {
      return Math.ceil((RATE_LIMIT_MS - diff) / 1000);
    }
    return 0;
  } catch {
    return 0;
  }
}

// Mark client post timestamp
export function recordCommentPostTime(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RATE_LIMIT_KEY, String(Date.now()));
  } catch {
    // Ignore
  }
}

/**
 * Helper to get separate comment character key for Hell Mode
 * Ensures Hell Mode comments are reset to 0 and completely isolated from Earth realm
 */
export function getEffectiveCommentCharId(characterId: string, isHellMode: boolean = false): string {
  return isHellMode ? `${characterId}_hell` : characterId;
}

/**
 * 1. Real-time subscription to comments of a specific character
 * Uses onSnapshot with 300ms debounce to prevent main-thread UI blocking
 */
export function subscribeToCharacterComments(
  characterId: string,
  onUpdate: (comments: CharacterComment[]) => void,
  isHellMode: boolean = false
): () => void {
  try {
    const targetId = getEffectiveCommentCharId(characterId, isHellMode);
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const itemsRef = collection(db, 'rp_comments', targetId, 'items');
    
    const unsubscribe = onSnapshot(
      itemsRef,
      (snapshot) => {
        const list: CharacterComment[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const uName = (data.userName || '').toLowerCase().trim();
          const cText = (data.commentText || '').toLowerCase();

          // Delete and filter out spoiler comment from "em iu" or spoiler text
          if (
            uName === 'em iu' ||
            uName.includes('em iu') ||
            uName.includes('em_iu') ||
            uName.includes('emiu') ||
            (characterId === 'char-15-thien' && (uName.includes('em') && (cText.includes('pass') || cText.includes('mật khẩu') || cText.includes('spoil'))))
          ) {
            // Delete asynchronously from Firestore
            deleteDoc(doc(db, 'rp_comments', targetId, 'items', docSnap.id)).catch(() => {});
            return;
          }

          list.push({
            id: docSnap.id,
            characterId: data.characterId || targetId,
            userName: data.userName || 'Vô danh',
            commentText: data.commentText || '',
            createdAt: data.createdAt || Date.now(),
            parentId: data.parentId || null,
            replyToUserName: data.replyToUserName || null,
            isAdmin: Boolean(data.isAdmin),
            imageUrl: data.imageUrl || null,
          });
        });
        // Sort newest first
        list.sort((a, b) => b.createdAt - a.createdAt);

        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          onUpdate(list);
        }, 300);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `rp_comments/${targetId}/items`);
      }
    );

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
    };
  } catch (err) {
    console.warn('[CommentsAPI] Firestore onSnapshot warning:', err);
    return () => {};
  }
}

/**
 * 2. Real-time subscription to all character comment counts
 * Reads /rp_comment_counts with 300ms debounce batching
 */
export function subscribeToAllCommentCounts(
  onCountsUpdate: (counts: Record<string, number>) => void
): () => void {
  try {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingCounts: Record<string, number> = {};
    const countsRef = collection(db, 'rp_comment_counts');

    const unsubscribe = onSnapshot(
      countsRef,
      (snapshot) => {
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data && typeof data.count === 'number') {
            pendingCounts[docSnap.id] = data.count;
          }
        });

        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          onCountsUpdate({ ...pendingCounts });
        }, 300);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'rp_comment_counts');
      }
    );

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
    };
  } catch (err) {
    console.warn('[CommentsAPI] Firestore counts onSnapshot warning:', err);
    return () => {};
  }
}

/**
 * Helper: Compress & prepare an image selected from user's device so it displays reliably for all users.
 * Uses Cloudinary if configured, otherwise compresses to compact JPEG Data URL (< 450KB) for Firestore persistence.
 */
export async function prepareCommentImage(
  file: File
): Promise<{ success: boolean; url?: string; message?: string }> {
  if (!file.type.startsWith('image/')) {
    return { success: false, message: 'Vui lòng chọn đúng tệp hình ảnh!' };
  }
  if (file.size > 15 * 1024 * 1024) {
    return { success: false, message: 'Ảnh quá lớn (tối đa 15MB)!' };
  }

  // 1. Optional Cloudinary upload if configured
  try {
    const cloudName = (import.meta as any).env?.VITE_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = (import.meta as any).env?.VITE_CLOUDINARY_UPLOAD_PRESET;
    if (cloudName && uploadPreset) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', uploadPreset);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.secure_url === 'string' && data.secure_url.startsWith('https://')) {
          return { success: true, url: data.secure_url };
        }
      }
    }
  } catch {
    // Fallback to client compression
  }

  // 2. Client-side Canvas compression guaranteed under Firestore document limits
  try {
    const compressedUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Không thể xử lý định dạng ảnh này'));
        img.onload = () => {
          const renderScaled = (maxDim: number, quality: number): string => {
            let width = img.width;
            let height = img.height;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.max(1, Math.round((height * maxDim) / width));
                width = maxDim;
              } else {
                width = Math.max(1, Math.round((width * maxDim) / height));
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return '';
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, width, height);
            return canvas.toDataURL('image/jpeg', quality);
          };

          let dataUrl = renderScaled(900, 0.8);
          if (dataUrl.length > 350000) {
            dataUrl = renderScaled(800, 0.68);
          }
          if (dataUrl.length > MAX_COMMENT_IMAGE_LENGTH) {
            dataUrl = renderScaled(640, 0.58);
          }
          if (dataUrl.length > MAX_COMMENT_IMAGE_LENGTH) {
            dataUrl = renderScaled(480, 0.5);
          }

          if (!dataUrl || dataUrl.length > MAX_COMMENT_IMAGE_LENGTH) {
            reject(new Error('Ảnh vẫn quá nặng sau khi nén, vui lòng chọn ảnh khác nhẹ hơn!'));
            return;
          }
          resolve(dataUrl);
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });

    return { success: true, url: compressedUrl };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Không thể xử lý tệp ảnh từ thiết bị!',
    };
  }
}

/**
 * 3. Submit a new comment with anti-spam check and dual API/Firestore fallback
 */
export async function postCharacterComment(
  characterId: string,
  userName: string,
  commentText: string,
  parentId?: string | null,
  replyToUserName?: string | null,
  isHellMode: boolean = false,
  isAdminPost: boolean = false,
  imageUrl?: string | null
): Promise<{ success: boolean; comment?: CharacterComment; message?: string; error?: string }> {
  const targetId = getEffectiveCommentCharId(characterId, isHellMode);
  const currentUser = auth.currentUser;
  const verifiedAdmin = Boolean(isAdminPost && isUserAdmin(currentUser?.email));
  const trimmedName = verifiedAdmin ? ADMIN_DISPLAY_NAME : userName.trim();
  const trimmedText = commentText.trim();
  const validParentId = parentId ? parentId.trim() : null;
  const validReplyTo = replyToUserName ? replyToUserName.trim() : null;
  const rawImage = typeof imageUrl === 'string' ? imageUrl.trim() : '';
  const validImageUrl =
    rawImage.length > 11 &&
    rawImage.length <= 500000 &&
    (rawImage.startsWith('data:image/') || rawImage.startsWith('https://'))
      ? rawImage
      : null;

  if (!trimmedName) {
    return { success: false, message: 'Vui lòng nhập Tên của bạn / Biệt danh!' };
  }
  if (trimmedName.length > 50) {
    return { success: false, message: 'Tên không được vượt quá 50 ký tự!' };
  }
  if (!trimmedText && !validImageUrl) {
    return { success: false, message: 'Vui lòng nhập Lời nhắn hoặc thêm ảnh đính kèm!' };
  }
  if (trimmedText.length > 250) {
    return { success: false, message: 'Lời nhắn không được vượt quá 250 ký tự!' };
  }

  // Check 5-second rate limiting (Admin skips cooldown)
  if (!verifiedAdmin) {
    const remaining = getCommentRateLimitRemaining();
    if (remaining > 0) {
      return {
        success: false,
        error: 'RATE_LIMITED',
        message: `Vui lòng đợi ${remaining} giây trước khi gửi tiếp!`,
      };
    }
  }

  const fingerprint = getDeviceFingerprint();
  const now = Date.now();

  // Detect static GitHub Pages host where Express /api/* routes do not exist
  const isStaticHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('.github.io') || window.location.protocol === 'file:');

  // Regular users on full-stack host try API route first; on GitHub Pages or Admin posts, write directly to Firestore
  if (!verifiedAdmin && !isStaticHost) {
    try {
      const res = await fetch(`/api/comments/${encodeURIComponent(targetId)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userName: trimmedName,
          commentText: trimmedText,
          fingerprint,
          parentId: validParentId,
          replyToUserName: validReplyTo,
          imageUrl: validImageUrl,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          recordCommentPostTime();
          return {
            success: true,
            comment: data.comment,
            message: validParentId ? 'Đã gửi phản hồi thành công! 💬' : 'Đã gửi lời nhắn thành công!',
          };
        } else {
          return {
            success: false,
            message: data.message || 'Không thể gửi bình luận.',
          };
        }
      }
    } catch (fetchErr) {
      console.warn('[CommentsAPI] API route unavailable, falling back to direct Firestore write:', fetchErr);
    }
  }

  // Direct Firestore write (always used for authenticated Admin posts, and fallback for regular users)
  try {
    const commentPayload: Record<string, any> = {
      characterId: targetId,
      userName: trimmedName,
      commentText: trimmedText,
      createdAt: now,
    };
    if (validParentId) commentPayload.parentId = validParentId;
    if (validReplyTo) commentPayload.replyToUserName = validReplyTo;
    if (verifiedAdmin) commentPayload.isAdmin = true;
    if (validImageUrl) commentPayload.imageUrl = validImageUrl;

    const itemsRef = collection(db, 'rp_comments', targetId, 'items');
    const docRef = await addDoc(itemsRef, commentPayload);

    // Update count
    try {
      const countRef = doc(db, 'rp_comment_counts', targetId);
      const countSnap = await getDoc(countRef);
      if (!countSnap.exists()) {
        await setDoc(countRef, { count: 1 });
      } else {
        await updateDoc(countRef, { count: increment(1) });
      }
    } catch {
      // Ignore count update error
    }

    if (!verifiedAdmin) {
      recordCommentPostTime();
    }

    return {
      success: true,
      comment: {
        id: docRef.id,
        characterId: targetId,
        userName: trimmedName,
        commentText: trimmedText,
        createdAt: now,
        parentId: validParentId,
        replyToUserName: validReplyTo,
        isAdmin: verifiedAdmin,
        imageUrl: validImageUrl,
      },
      message: validParentId ? 'Đã gửi phản hồi thành công! 💬' : 'Đã gửi lời nhắn thành công!',
    };
  } catch (fsErr: any) {
    handleFirestoreError(fsErr, OperationType.CREATE, `rp_comments/${targetId}/items`);
    if (verifiedAdmin && (fsErr?.code === 'permission-denied' || String(fsErr?.message || '').includes('permission'))) {
      return {
        success: false,
        message: `Không đủ quyền Admin. Vui lòng đăng nhập lại bằng Google (${ADMIN_EMAIL}) để xác thực!`,
      };
    }
    return {
      success: false,
      message: 'Lỗi gửi bình luận. Vui lòng kiểm tra kết nối mạng và thử lại!',
    };
  }
}

/**
 * 4. Delete ONLY the single selected comment by its unique document ID from Firestore.
 * Does NOT delete other comments by the same username or any other documents.
 * Strictly restricted to verified Admin (hiendichai@gmail.com) by both client check and Firestore Security Rules.
 */
export async function deleteCharacterComment(
  characterId: string,
  commentId: string,
  isHellMode: boolean = false
): Promise<{ success: boolean; message?: string }> {
  const currentUser = auth.currentUser;
  if (!isUserAdmin(currentUser?.email)) {
    return {
      success: false,
      message: 'Chỉ tài khoản Admin (Mộng chè) mới có quyền xóa nhận xét!',
    };
  }

  const targetId = getEffectiveCommentCharId(characterId, isHellMode);

  try {
    const targetRef = doc(db, 'rp_comments', targetId, 'items', commentId);
    await deleteDoc(targetRef);

    // Sync exact remaining count to /rp_comment_counts/{targetId} so card badge & everywhere else stay consistent
    try {
      const itemsRef = collection(db, 'rp_comments', targetId, 'items');
      const countSnapshot = await getCountFromServer(itemsRef);
      const exactRemainingCount = Math.max(0, countSnapshot.data().count);
      const countRef = doc(db, 'rp_comment_counts', targetId);
      await setDoc(countRef, { count: exactRemainingCount });
    } catch (countErr) {
      console.warn('[CommentsAPI] Could not sync exact comment count after delete:', countErr);
    }

    return {
      success: true,
      message: 'Đã xóa nhận xét này khỏi hệ thống.',
    };
  } catch (err: any) {
    handleFirestoreError(err, OperationType.DELETE, `rp_comments/${targetId}/items/${commentId}`);
    if (err?.code === 'permission-denied' || String(err?.message || '').includes('permission')) {
      return {
        success: false,
        message: `Không đủ quyền xóa. Vui lòng đăng nhập lại bằng Google (${ADMIN_EMAIL}) để xác thực!`,
      };
    }
    return {
      success: false,
      message: 'Không thể xóa nhận xét lúc này. Vui lòng thử lại!',
    };
  }
}
