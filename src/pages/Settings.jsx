import Reveal from '../components/Reveal'
import { languages } from '../i18n/translations'
import { useApp } from '../context/useApp'

export default function Settings() {
  const { t, theme, toggleTheme, locale, setLocale, isAuthenticated, openAuth } = useApp()

  return (
    <div className="container page-hero account-page">
      <Reveal>
        <h1>{t('settings.title')}</h1>
      </Reveal>
      <Reveal>
        <div className="account-form-card settings-card">
          <div className="account-setting">
            <div>
              <span>{t('account.appearance')}</span>
              <small>{theme === 'dark' ? t('account.dark') : t('account.light')}</small>
            </div>
            <button
              type="button"
              className={`theme-switch ${theme === 'dark' ? 'is-dark' : ''}`}
              onClick={toggleTheme}
            >
              <span />
            </button>
          </div>

          <div className="account-language">
            <span>{t('account.language')}</span>
            <div>
              {languages.map((language) => (
                <button
                  type="button"
                  key={language.code}
                  className={locale === language.code ? 'is-active' : ''}
                  onClick={() => setLocale(language.code)}
                >
                  {language.label}
                </button>
              ))}
            </div>
          </div>

          {!isAuthenticated ? (
            <button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>
              {t('nav.signIn')}
            </button>
          ) : null}
        </div>
      </Reveal>
    </div>
  )
}
