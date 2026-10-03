import SelectMenu from './SelectMenu'
import { styleOptions } from '../lib/styles'

function NumberField({ label, field, form, setForm, min = '0', step, required = false }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        step={step}
        value={form[field]}
        onChange={(e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))}
        required={required}
      />
    </label>
  )
}

export default function ProjectFields({ form, setForm, t }) {
  const shared = { form, setForm }
  return (
    <>
      <div className="field-row">
        <label className="field">
          <span>{t('owner.projectName')}</span>
          <input
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            required
          />
        </label>
      </div>

      <div className="field-row">
        <label className="field">
          <span>{t('owner.projectCategory')}</span>
          <SelectMenu
            aria-label={t('owner.projectCategory')}
            value={form.category}
            onChange={(category) => setForm((prev) => ({ ...prev, category }))}
            options={[
              { value: 'interior', label: t('owner.catInterior') },
              { value: 'exterior', label: t('owner.catExterior') },
            ]}
          />
        </label>
        <label className="field">
          <span>{t('owner.style')}</span>
          <SelectMenu
            aria-label={t('owner.style')}
            value={form.style}
            onChange={(style) => setForm((prev) => ({ ...prev, style }))}
            options={styleOptions()}
          />
        </label>
      </div>

      <div className="field-row triple">
        <NumberField {...shared} label={t('owner.projectPrice')} field="price" min="1" required />
        <NumberField {...shared} label={t('owner.areaSqm')} field="areaSqm" min="1" required />
        <NumberField {...shared} label={t('owner.stories')} field="stories" min="1" />
      </div>

      <div className="field-row triple">
        <NumberField {...shared} label={t('owner.bedrooms')} field="bedrooms" />
        <NumberField {...shared} label={t('owner.bathrooms')} field="bathrooms" />
        <NumberField {...shared} label={t('owner.garage')} field="garageCars" />
      </div>

      <div className="field-row">
        <NumberField {...shared} label={t('owner.widthM')} field="widthM" step="0.1" />
        <NumberField {...shared} label={t('owner.depthM')} field="depthM" step="0.1" />
      </div>

      <label className="field">
        <span>{t('owner.projectDesc')}</span>
        <textarea
          value={form.description}
          onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
          required
        />
      </label>
    </>
  )
}
