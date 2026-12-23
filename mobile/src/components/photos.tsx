// Photo picker row (B-40 review, B-41 report): thumbnails + dashed camera tile
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, X } from 'lucide-react-native';
import { errorMessage, imageUrl, uploadImage } from '@/api/client';
import { colors, radius } from '@/theme';

/** Opens the photo library and uploads the chosen image; returns its server path or undefined. */
export async function pickAndUpload(): Promise<string | undefined> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Chưa có quyền truy cập ảnh', 'Hãy cho phép FoodSave truy cập ảnh trong Cài đặt.');
    return undefined;
  }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
  if (res.canceled || !res.assets[0]) return undefined;
  return uploadImage(res.assets[0].uri);
}

/** Uploaded image paths are kept by the parent; this only adds/removes. */
export function PhotoPicker({ value, onChange, max = 4 }: { value: string[]; onChange: React.Dispatch<React.SetStateAction<string[]>>; max?: number }) {
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      const url = await pickAndUpload();
      if (url) onChange((prev) => [...prev, url]);
    } catch (e) {
      Alert.alert('Không tải được ảnh', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={s.row}>
      {value.map((u) => (
        <View key={u} style={s.tile}>
          <Image source={{ uri: imageUrl(u) }} style={StyleSheet.absoluteFill} />
          <Pressable onPress={() => onChange((prev) => prev.filter((x) => x !== u))} hitSlop={8} style={s.remove}>
            <X size={14} color={colors.onPrimary} />
          </Pressable>
        </View>
      ))}
      {value.length < max && (
        <Pressable onPress={add} disabled={busy} style={[s.tile, s.add]}>
          {busy ? <ActivityIndicator color={colors.primary500} /> : <Camera size={24} color={colors.primary500} />}
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { width: 88, height: 88, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.primary50, alignItems: 'center', justifyContent: 'center' },
  add: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary500 },
  remove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
});
