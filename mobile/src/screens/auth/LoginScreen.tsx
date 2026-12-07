import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AnimatedEntrance,
  Banner,
  Box,
  Button,
  Logo,
  Text,
  TextInput,
  VStack,
  WakingUpBanner,
} from '../../components';
import { DevRoleSwitcher } from '../../components/dev/DevRoleSwitcher';
import { useLoginForm } from '../../features/auth/useLoginForm';
import type { AuthRepository } from '../../repositories/types';
import { useTheme } from '../../theme';

export interface LoginScreenProps {
  readonly repository?: AuthRepository;
}

/**
 * Screen 2: Branded Login with top brand hero, AuthRepository sign-in form,
 * validation, loading state, and explicit "Server not connected" error handling.
 */
export function LoginScreen({ repository }: LoginScreenProps) {
  const { theme, isDark } = useTheme();
  const {
    identifier,
    password,
    fieldErrors,
    submitError,
    isLoading,
    supportsPasswordReset,
    setIdentifier,
    setPassword,
    submit,
    clearSubmitError,
  } = useLoginForm(repository);

  const { colors, radii, spacing } = theme;

  return (
    <SafeAreaView
      testID="login-screen"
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
            paddingTop: spacing[16],
            paddingBottom: spacing[24],
            justifyContent: 'space-between',
            gap: spacing[20],
          }}
        >
          <VStack gap={20}>
            <AnimatedEntrance index={0}>
              <View
                testID="login-brand-hero"
                style={[
                  styles.heroBanner,
                  {
                    backgroundColor: colors.brand.black,
                    borderRadius: radii.xl,
                    borderColor: isDark ? colors.border : 'transparent',
                    borderWidth: isDark ? 1 : 0,
                    paddingVertical: spacing[24],
                    paddingHorizontal: spacing[20],
                    gap: spacing[12],
                  },
                ]}
              >
                <Logo variant="mark" tone="lime" surfaceTone="dark" size={64} />
                <VStack gap={4} align="center">
                  <Text variant="display" color={colors.brand.offWhite} align="center">
                    Hello Campus
                  </Text>
                  <Text variant="title" color={colors.brand.lime} align="center">
                    Your Campus. Your World.
                  </Text>
                </VStack>
              </View>
            </AnimatedEntrance>

            <AnimatedEntrance index={1}>
              <VStack gap={16}>
                <VStack gap={4}>
                  <Text variant="h1">Welcome back</Text>
                  <Text variant="body" tone="secondary">
                    Sign in with your register number, staff ID, or email to continue.
                  </Text>
                </VStack>

                <Box bg="surface" p={20} radius="xl" border elevation="sm">
                  <VStack gap={16}>
                    <WakingUpBanner testID="login-waking-up-banner" />
                    {submitError ? (
                      <Banner
                        testID="login-error-banner"
                        tone="danger"
                        title={submitError.title}
                        message={submitError.message}
                        onDismiss={clearSubmitError}
                      />
                    ) : null}

                    <TextInput
                      testID="login-identifier-input"
                      label="Register Number / Staff ID / Email"
                      placeholder="e.g. DEMO2601, FAC-DEMO-01, or email"
                      leftIcon="user"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="default"
                      textContentType="username"
                      returnKeyType="next"
                      value={identifier}
                      onChangeText={setIdentifier}
                      error={fieldErrors.identifier}
                      editable={!isLoading}
                    />

                    <TextInput
                      testID="login-password-input"
                      label="Password"
                      placeholder="Enter your password"
                      isPassword
                      textContentType="password"
                      returnKeyType="done"
                      value={password}
                      onChangeText={setPassword}
                      onSubmitEditing={submit}
                      error={fieldErrors.password}
                      editable={!isLoading}
                    />

                    {supportsPasswordReset ? (
                      <Button
                        label="Forgot password?"
                        variant="ghost"
                        size="sm"
                        onPress={() => {}}
                        testID="login-forgot-password"
                      />
                    ) : null}

                    <Button
                      testID="login-submit-button"
                      label={isLoading ? 'Signing In...' : 'Sign In'}
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={isLoading}
                      onPress={submit}
                    />
                  </VStack>
                </Box>
              </VStack>
            </AnimatedEntrance>
          </VStack>

          {__DEV__ ? <DevRoleSwitcher /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  heroBanner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
