import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

// 사진은 휴대폰 앱 폴더에만 저장하고 서버로 보내지 않는다(spec.md §8).
function photoDir(): Directory {
  const dir = new Directory(Paths.document, 'photos');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export type PickResult = { status: 'ok'; uri: string } | { status: 'cancel' } | { status: 'denied' };

export async function pickPhoto(source: 'library' | 'camera'): Promise<PickResult> {
  const perm =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return { status: 'denied' };
  const opts: ImagePicker.ImagePickerOptions = {
    mediaTypes: 'images',
    quality: 0.6,
    allowsEditing: true,
    aspect: [1, 1],
  };
  const res =
    source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets[0]) return { status: 'cancel' };
  const src = new File(res.assets[0].uri);
  const dest = new File(photoDir(), `${Date.now()}-${Math.round(Math.random() * 1e6)}.jpg`);
  src.copy(dest);
  return { status: 'ok', uri: dest.uri };
}

export function deletePhoto(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // 이미 없으면 무시
  }
}
