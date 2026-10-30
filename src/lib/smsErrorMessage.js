export function smsErrorMessage(code, t) {
  if (code === 'sms_not_configured') return t('auth.errorSmsNotConfigured')
  if (code === 'sms_test_mode') return t('auth.errorSmsTestMode')
  if (code === 'eskiz_auth_http_401') return t('auth.errorEskizAuth')
  if (String(code || '').startsWith('eskiz_')) return t('auth.errorSmsSend')
  return null
}
