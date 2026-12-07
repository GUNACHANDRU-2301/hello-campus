import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AnimatedEntrance,
  Banner,
  Box,
  Button,
  Text,
  TextInput,
  VStack,
  WakingUpBanner,
} from '../../components';
import { useForcePasswordChange } from '../../features/auth/useForcePasswordChange';
import type { AuthRepository } from '../../repositories/types';
import { useTheme } from '../../theme';

export interface ForcePasswordChangeScreenProps {
  readonly repository?: AuthRepository;
}

/** Forced onboarding security step shown whenever the backend sets `mustRotatePassword: true`. */
export function ForcePasswordChangeScreen({ repository }: ForcePasswordChangeScreenProps) {
  const { theme } = useTheme();
  const {
    accountLabel,
    currentPassword,
    newPassword,
    confirmPassword,
    errors,
    submitError,
    isLoading,
    setCurrentPassword,
    setNewPassword,
    setConfirmPassword,
    submit,
    signOut,
  } = useForcePasswordChange(repository);

  const { colors, spacing } = theme;

  return (
    <SafeAreaView
      testID="force-password-screen"
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: spacing[20],
            paddingVertical: spacing[24],
            justifyContent: 'center',
            gap: spacing[20],
          }}
        >
          <AnimatedEntrance index={0}>
            <VStack gap={8}>
              <Text variant="h1">Set a new password</Text>
              <Text variant="body" tone="secondary">
                {accountLabel
                  ? `Signed in as ${accountLabel}. Update your temporary password before continuing.`
                  : 'Update your temporary password before continuing.'}
              </Text>
            </VStack>
          </AnimatedEntrance>

          <AnimatedEntrance index={1}>
            <Box bg="surface" p={20} radius="xl" border elevation="sm">
              <VStack gap={16}>
                <WakingUpBanner testID="force-pw-waking-up-banner" />
                {submitError ? (
                  <Banner
                    testID="force-pw-error-banner"
                    tone="danger"
                    title="Could not update password"
                    message={submitError}
                  />
                ) : null}

                <TextInput
                  testID="force-pw-current-input"
                  label="Current Password"
                  placeholder="DOB (DDMMYYYY) or temporary password"
                  isPassword
                  textContentType="password"
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  error={errors.current}
                  editable={!isLoading}
                />

                <TextInput
                  testID="force-pw-new-input"
                  label="New Password"
                  placeholder="8+ chars with upper, lower & number"
                  isPassword
                  textContentType="newPassword"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  error={errors.next}
                  editable={!isLoading}
                />

                <TextInput
                  testID="force-pw-confirm-input"
                  label="Confirm New Password"
                  placeholder="Re-enter your new password"
                  isPassword
                  textContentType="newPassword"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  onSubmitEditing={submit}
                  error={errors.confirm}
                  editable={!isLoading}
                />

                <Button
                  testID="force-pw-submit-button"
                  label={isLoading ? 'Updating Password...' : 'Save & Continue'}
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={isLoading}
                  onPress={submit}
                />

                <Button
                  testID="force-pw-signout-button"
                  label="Sign Out"
                  variant="ghost"
                  size="sm"
                  disabled={isLoading}
                  onPress={() => {
                    void signOut();
                  }}
                />
              </VStack>
            </Box>
          </AnimatedEntrance>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
});
