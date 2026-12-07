import * as React from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';

/**
 * Bottom sheet for short decisions (product actions, list picker, rename). Built on the platform Modal so
 * it works in Expo Go without native sheet libraries; tapping the dimmed area or the system back closes it.
 */
export function Sheet({
  visible,
  onClose,
  title,
  description,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  description?: string | null;
  children: React.ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      {/* A Modal is its own window: insets must be measured inside it, not inherited from the app root. */}
      <SafeAreaProvider>
        <SheetBody onClose={onClose} title={title} description={description}>
          {children}
        </SheetBody>
      </SafeAreaProvider>
    </Modal>
  );
}

function SheetBody({
  onClose,
  title,
  description,
  children,
}: {
  onClose: () => void;
  title?: string;
  description?: string | null;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    // "padding" lifts the sheet by the keyboard height on both platforms; the Modal window itself does not
    // resize once the status bar is translucent on Android.
    <KeyboardAvoidingView behavior="padding" className="flex-1 justify-end">
      <Pressable
        className="absolute inset-0 bg-foreground/40"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Fechar"
      />
      <View
        className="max-h-[85%] rounded-t-3xl bg-card px-5 pt-3"
        style={{ paddingBottom: insets.bottom + 16 }}
        accessibilityViewIsModal>
        <View className="mb-4 h-1 w-10 self-center rounded-full bg-border" />
        {title ? (
          <View className="mb-4 gap-1">
            <Text className="font-sans-semibold text-lg text-foreground" accessibilityRole="header">
              {title}
            </Text>
            {description ? (
              <Text className="text-sm text-muted-foreground">{description}</Text>
            ) : null}
          </View>
        ) : null}
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
