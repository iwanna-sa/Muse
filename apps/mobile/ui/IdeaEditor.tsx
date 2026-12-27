import { useCallback } from 'react';
import { Image, Switch, TextInput, View } from 'react-native';
import * as Picker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { ideaCopy, useIdeaEditor, type IdeaRequest } from '@muse/design/idea-editor';
import { nativeIdeaRequest } from './LocalSession';
import { Label, Button, useDisplay } from './Components';

export function IdeaEditor({ account }: { account: string }) {
  const { colors, locale } = useDisplay();
  const send = useCallback<IdeaRequest>(
    (...args) => nativeIdeaRequest(account, ...args),
    [account],
  );
  const e = useIdeaEditor(send),
    t = ideaCopy[locale];
  const locked = e.busy || !e.ready;
  const action = (title: string, fn: () => void, disabled = false) => (
    <Button state={locked || disabled ? 'disabled' : 'default'} onPress={fn}>
      {title}
    </Button>
  );
  return (
    <View style={{ gap: 14, padding: 16, backgroundColor: colors.surface, borderRadius: 16 }}>
      {e.submitted ? (
        <>
          <Label variant="Section">{t.sent}</Label>
          <Button onPress={e.reload}>{t.again}</Button>
        </>
      ) : (
        <>
          <Label>{t.private}</Label>
          {(['title', 'description', 'credit'] as const).map((key) => (
            <View key={key}>
              <Label>{t[key]}</Label>
              <TextInput
                accessibilityLabel={t[key]}
                editable={!locked}
                value={e.fields[key]}
                multiline={key === 'description'}
                maxLength={key === 'description' ? 700 : 160}
                onChangeText={(v) => e.setFields({ ...e.fields, [key]: v })}
                style={{
                  minHeight: 48,
                  padding: 10,
                  borderWidth: 1,
                  borderRadius: 8,
                  borderColor: colors.controlBorder,
                  color: colors.text,
                }}
              />
            </View>
          ))}
          <Label>{t.original}</Label>
          <Switch
            accessibilityLabel={t.original}
            disabled={locked}
            value={e.fields.original}
            onValueChange={(original) => e.setFields({ ...e.fields, original })}
          />
          {e.image ? (
            <Image
              accessibilityLabel={t.alt}
              source={{ uri: e.image }}
              resizeMode="contain"
              style={{ width: '100%', height: 190 }}
            />
          ) : null}
          {e.draft?.hasImage
            ? action(t.remove, e.remove)
            : action(
                t.pick,
                () =>
                  void e.upload(async () => {
                    const result = await Picker.launchImageLibraryAsync({
                      mediaTypes: ['images'],
                      quality: 1,
                    });
                    if (result.canceled) return;
                    const asset = result.assets[0];
                    if (!asset) return;
                    const file = new File(asset.uri);
                    if (file.size > 5 * 1024 * 1024) throw Error('invalid_size');
                    const mime = asset.mimeType || file.type;
                    if (!['image/jpeg', 'image/png'].includes(mime)) throw Error('invalid_type');
                    return { bytes: await file.arrayBuffer(), mime };
                  }),
                !e.fields.title.trim(),
              )}
          {action(t.save, e.save, !e.fields.title.trim())}
          {action(
            t.submit,
            e.submit,
            !e.image ||
              !e.draft?.hasImage ||
              !e.fields.original ||
              !e.fields.credit.trim() ||
              !e.fields.title.trim(),
          )}
          {(e.busy || e.message) && (
            <Label>{e.busy ? t.busy : e.message ? t[e.message] : ''}</Label>
          )}
          {e.message && !['saved', 'added'].includes(e.message) && (
            <Button onPress={e.reload}>{t.reload}</Button>
          )}
        </>
      )}
    </View>
  );
}
