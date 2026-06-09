import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Settings as SettingsIcon, Plus, Trash2, Edit2, X, Save, RotateCcw, Volume2 } from 'lucide-react';
import { settingsAPI, authAPI, templateAPI } from '../services/api';
import { LoadingSpinner } from '../components/Shared';
import { useTheme, DEFAULT_THEME } from '../context/ThemeContext';
import { useFeeAlerts } from '../context/FeeAlertContext';
import {
  ALERT_SOUND_OPTIONS,
  DEFAULT_ALERT_SOUND,
  playNotificationSound,
  unlockAudio,
} from '../utils/alertSound';
import toast from 'react-hot-toast';

export default function Settings() {
  const { theme, updateTheme, reloadTheme } = useTheme();
  const { reloadAlertSettings } = useFeeAlerts();
  const [customFields, setCustomFields] = useState([]);
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showFieldForm, setShowFieldForm] = useState(false);
  const [editingField, setEditingField] = useState(null);
  const [fieldForm, setFieldForm] = useState({
    field_name: '', field_label: '', field_type: 'text',
    field_options: '', is_required: false, display_order: 0,
  });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showPkgForm, setShowPkgForm] = useState(false);
  const [editingPkg, setEditingPkg] = useState(null);
  const [pkgForm, setPkgForm] = useState({
    name: '', description: '', default_monthly_fee: '', duration_months: 1, is_active: true,
  });
  const [themeForm, setThemeForm] = useState({
    gym_name: DEFAULT_THEME.gym_name,
    theme_primary: DEFAULT_THEME.theme_primary,
    theme_accent: DEFAULT_THEME.theme_accent,
    theme_bg_primary: DEFAULT_THEME.theme_bg_primary,
    theme_bg_secondary: DEFAULT_THEME.theme_bg_secondary,
  });
  const [logoPreview, setLogoPreview] = useState(null);
  const [savingTheme, setSavingTheme] = useState(false);
  const [alertForm, setAlertForm] = useState({
    alert_sound_enabled: 'true',
    alert_sound_type: DEFAULT_ALERT_SOUND.type,
    alert_sound_duration: String(DEFAULT_ALERT_SOUND.duration),
    alert_poll_seconds: '30',
    alert_sound_path: '',
  });
  const [customSoundLabel, setCustomSoundLabel] = useState('');
  const [savingAlert, setSavingAlert] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [fieldsRes, pkgRes] = await Promise.all([
        settingsAPI.getAllCustomFields(),
        settingsAPI.getAllPackages(),
      ]);
      setCustomFields(fieldsRes.data.data);
      setPackages(pkgRes.data.data);
    } catch {
      toast.error('Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    templateAPI.getGymSettings().then((res) => {
      const s = res.data.data || {};
      setAlertForm({
        alert_sound_enabled: s.alert_sound_enabled ?? 'true',
        alert_sound_type: s.alert_sound_type || DEFAULT_ALERT_SOUND.type,
        alert_sound_duration: s.alert_sound_duration || String(DEFAULT_ALERT_SOUND.duration),
        alert_poll_seconds: s.alert_poll_seconds || '30',
        alert_sound_path: s.alert_sound_path || '',
      });
      if (s.alert_sound_path) {
        setCustomSoundLabel(s.alert_sound_path.split('/').pop());
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (theme) {
      setThemeForm({
        gym_name: theme.gym_name || DEFAULT_THEME.gym_name,
        theme_primary: theme.theme_primary || DEFAULT_THEME.theme_primary,
        theme_accent: theme.theme_accent || DEFAULT_THEME.theme_accent,
        theme_bg_primary: theme.theme_bg_primary || DEFAULT_THEME.theme_bg_primary,
        theme_bg_secondary: theme.theme_bg_secondary || DEFAULT_THEME.theme_bg_secondary,
      });
      if (theme.app_logo_path) setLogoPreview(`/uploads/${theme.app_logo_path}`);
    }
  }, [theme]);

  const handleAppLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('logo', file);
    try {
      const res = await templateAPI.uploadAppLogo(formData);
      setLogoPreview(URL.createObjectURL(file));
      updateTheme({ app_logo_path: res.data.data.app_logo_path });
      toast.success('Application logo updated');
    } catch {
      toast.error('Logo upload failed');
    }
  };

  const handleSaveTheme = async () => {
    setSavingTheme(true);
    try {
      await templateAPI.updateGymSettings(themeForm);
      updateTheme(themeForm);
      await reloadTheme();
      toast.success('Theme saved');
    } catch {
      toast.error('Failed to save theme');
    } finally {
      setSavingTheme(false);
    }
  };

  const handleResetThemeColors = async () => {
    const defaults = {
      theme_primary: DEFAULT_THEME.theme_primary,
      theme_accent: DEFAULT_THEME.theme_accent,
      theme_bg_primary: DEFAULT_THEME.theme_bg_primary,
      theme_bg_secondary: DEFAULT_THEME.theme_bg_secondary,
    };
    setSavingTheme(true);
    try {
      await templateAPI.updateGymSettings(defaults);
      setThemeForm((prev) => ({ ...prev, ...defaults }));
      updateTheme(defaults);
      await reloadTheme();
      toast.success('Theme colors reset to defaults');
    } catch {
      toast.error('Failed to reset theme colors');
    } finally {
      setSavingTheme(false);
    }
  };

  const handleSaveAlertSettings = async () => {
    setSavingAlert(true);
    try {
      await templateAPI.updateGymSettings(alertForm);
      await reloadAlertSettings();
      toast.success('Alert settings saved');
    } catch {
      toast.error('Failed to save alert settings');
    } finally {
      setSavingAlert(false);
    }
  };

  const handleTestAlertSound = async () => {
    await unlockAudio();
    await playNotificationSound({
      type: alertForm.alert_sound_type,
      duration: parseFloat(alertForm.alert_sound_duration) || DEFAULT_ALERT_SOUND.duration,
      customPath: alertForm.alert_sound_path,
    });
  };

  const handleAlertSoundUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('sound', file);
    try {
      const res = await templateAPI.uploadAlertSound(formData);
      const path = res.data.data.alert_sound_path;
      setAlertForm((prev) => ({
        ...prev,
        alert_sound_type: 'custom',
        alert_sound_path: path,
      }));
      setCustomSoundLabel(file.name);
      await reloadAlertSettings();
      toast.success('Custom alert sound uploaded');
    } catch {
      toast.error('Sound upload failed');
    }
  };

  const resetFieldForm = () => {
    setFieldForm({ field_name: '', field_label: '', field_type: 'text', field_options: '', is_required: false, display_order: 0 });
    setEditingField(null);
    setShowFieldForm(false);
  };

  const handleSaveField = async () => {
    try {
      const data = {
        ...fieldForm,
        field_options: fieldForm.field_options ? fieldForm.field_options.split(',').map((s) => s.trim()) : null,
      };

      if (editingField) {
        await settingsAPI.updateCustomField(editingField.id, data);
        toast.success('Field updated');
      } else {
        await settingsAPI.createCustomField(data);
        toast.success('Field created');
      }
      resetFieldForm();
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save field');
    }
  };

  const handleDeleteField = async (id) => {
    if (!confirm('Remove this custom field?')) return;
    try {
      await settingsAPI.deleteCustomField(id);
      toast.success('Field removed');
      loadData();
    } catch {
      toast.error('Failed to remove field');
    }
  };

  const handleEditField = (field) => {
    setEditingField(field);
    const options = field.field_options
      ? (typeof field.field_options === 'string' ? JSON.parse(field.field_options) : field.field_options)
      : [];
    setFieldForm({
      field_name: field.field_name,
      field_label: field.field_label,
      field_type: field.field_type,
      field_options: options.join(', '),
      is_required: !!field.is_required,
      display_order: field.display_order,
    });
    setShowFieldForm(true);
  };

  const resetPkgForm = () => {
    setPkgForm({ name: '', description: '', default_monthly_fee: '', duration_months: 1, is_active: true });
    setEditingPkg(null);
    setShowPkgForm(false);
  };

  const handleSavePackage = async () => {
    try {
      const data = {
        ...pkgForm,
        default_monthly_fee: parseFloat(pkgForm.default_monthly_fee),
        duration_months: parseInt(pkgForm.duration_months, 10) || 1,
      };
      if (editingPkg) {
        await settingsAPI.updatePackage(editingPkg.id, data);
        toast.success('Package updated');
      } else {
        await settingsAPI.createPackage(data);
        toast.success('Package created');
      }
      resetPkgForm();
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save package');
    }
  };

  const handleEditPackage = (pkg) => {
    setEditingPkg(pkg);
    setPkgForm({
      name: pkg.name,
      description: pkg.description || '',
      default_monthly_fee: pkg.default_monthly_fee,
      duration_months: pkg.duration_months,
      is_active: !!pkg.is_active,
    });
    setShowPkgForm(true);
  };

  const handleDeletePackage = async (id) => {
    if (!confirm('Deactivate this package?')) return;
    try {
      await settingsAPI.deletePackage(id);
      toast.success('Package deactivated');
      loadData();
    } catch {
      toast.error('Failed to deactivate package');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    try {
      await authAPI.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      toast.success('Password changed successfully');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to change password');
    }
  };

  if (loading) return <div className="page"><LoadingSpinner /></div>;

  return (
    <div className="page">
      <div className="page-header">
        <h1><SettingsIcon size={28} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />Settings</h1>
        <p>Manage custom form fields, packages, and account security</p>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h3 className="card-title" style={{ marginBottom: '1rem' }}>Application Logo & Theme</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem', alignItems: 'flex-start' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>App Logo</label>
            <div className="theme-logo-preview">
              {logoPreview ? (
                <img src={logoPreview} alt="App logo" />
              ) : (
                <span style={{ color: 'var(--text-muted)' }}>No logo</span>
              )}
            </div>
            <label className="btn btn-secondary btn-sm" style={{ marginTop: '0.5rem', cursor: 'pointer' }}>
              Upload Logo
              <input type="file" accept="image/*" hidden onChange={handleAppLogoUpload} />
            </label>
          </div>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div className="form-group">
              <label>Gym / App Name</label>
              <input className="form-control" value={themeForm.gym_name} onChange={(e) => setThemeForm({ ...themeForm, gym_name: e.target.value })} />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Primary Color</label>
                <input type="color" className="form-control" value={themeForm.theme_primary} onChange={(e) => setThemeForm({ ...themeForm, theme_primary: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Accent Color</label>
                <input type="color" className="form-control" value={themeForm.theme_accent} onChange={(e) => setThemeForm({ ...themeForm, theme_accent: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Background</label>
                <input type="color" className="form-control" value={themeForm.theme_bg_primary} onChange={(e) => setThemeForm({ ...themeForm, theme_bg_primary: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Card / Sidebar</label>
                <input type="color" className="form-control" value={themeForm.theme_bg_secondary} onChange={(e) => setThemeForm({ ...themeForm, theme_bg_secondary: e.target.value })} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button className="btn btn-primary btn-sm" onClick={handleSaveTheme} disabled={savingTheme}>
                <Save size={16} /> {savingTheme ? 'Saving...' : 'Save Theme'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleResetThemeColors}
                disabled={savingTheme}
                title="Restore default STHENOS color palette"
              >
                <RotateCcw size={16} /> Reset Colors
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h3 className="card-title" style={{ marginBottom: '1rem' }}>Fee Alert Sound</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '1rem' }}>
          Choose a built-in alert tone, set how long it plays, or upload your own audio file (MP3, WAV, OGG).
        </p>
        <div className="form-row">
          <div className="form-group">
            <label>Alert Sound</label>
            <select
              className="form-control"
              value={alertForm.alert_sound_type}
              onChange={(e) => setAlertForm({ ...alertForm, alert_sound_type: e.target.value })}
            >
              {ALERT_SOUND_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Duration (seconds)</label>
            <input
              type="number"
              className="form-control"
              min="0.5"
              max="10"
              step="0.5"
              value={alertForm.alert_sound_duration}
              onChange={(e) => setAlertForm({ ...alertForm, alert_sound_duration: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label>Poll Interval (seconds)</label>
            <input
              type="number"
              className="form-control"
              min="10"
              max="300"
              step="5"
              value={alertForm.alert_poll_seconds}
              onChange={(e) => setAlertForm({ ...alertForm, alert_poll_seconds: e.target.value })}
            />
          </div>
        </div>

        {alertForm.alert_sound_type === 'custom' && (
          <div style={{ marginBottom: '1rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>Custom Sound File</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                Upload Audio
                <input type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a" hidden onChange={handleAlertSoundUpload} />
              </label>
              {customSoundLabel && (
                <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>{customSoundLabel}</span>
              )}
              {alertForm.alert_sound_path && (
                <a href={`/uploads/${alertForm.alert_sound_path}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                  Preview File
                </a>
              )}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveAlertSettings} disabled={savingAlert}>
            <Save size={16} /> {savingAlert ? 'Saving...' : 'Save Alert Settings'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleTestAlertSound}>
            <Volume2 size={16} /> Test Sound
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h3 className="card-title">Custom Form Fields</h3>
          <button className="btn btn-primary btn-sm" onClick={() => { resetFieldForm(); setShowFieldForm(true); }}>
            <Plus size={16} /> Add Field
          </button>
        </div>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '1rem' }}>
          Add, update, or remove custom fields on the registration form without code changes.
        </p>

        {customFields.length ? (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Required</th>
                  <th>Order</th>
                  <th>Active</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {customFields.map((field) => (
                  <tr key={field.id}>
                    <td>{field.field_label}</td>
                    <td><code>{field.field_name}</code></td>
                    <td>{field.field_type}</td>
                    <td>{field.is_required ? 'Yes' : 'No'}</td>
                    <td>{field.display_order}</td>
                    <td>{field.is_active ? '✓' : '✗'}</td>
                    <td>
                      <button className="btn btn-sm btn-secondary" onClick={() => handleEditField(field)} style={{ marginRight: 4 }}>
                        <Edit2 size={14} />
                      </button>
                      <button className="btn btn-sm btn-danger" onClick={() => handleDeleteField(field.id)}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ color: 'var(--text-secondary)' }}>No custom fields configured.</p>
        )}
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h3 className="card-title">Package Types</h3>
          <button className="btn btn-primary btn-sm" onClick={() => { resetPkgForm(); setShowPkgForm(true); }}>
            <Plus size={16} /> Add Package
          </button>
        </div>
        <div className="table-container">
          <table>
            <thead>
              <tr><th>Name</th><th>Description</th><th>Monthly Fee</th><th>Duration</th><th>Active</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {packages.map((pkg) => (
                <tr key={pkg.id}>
                  <td><strong>{pkg.name}</strong></td>
                  <td>{pkg.description || '—'}</td>
                  <td>PKR {parseFloat(pkg.default_monthly_fee).toLocaleString()}</td>
                  <td>{pkg.duration_months} month(s)</td>
                  <td>{pkg.is_active ? '✓' : '✗'}</td>
                  <td>
                    <button className="btn btn-sm btn-secondary" onClick={() => handleEditPackage(pkg)} style={{ marginRight: 4 }}>
                      <Edit2 size={14} />
                    </button>
                    {pkg.is_active ? (
                      <button className="btn btn-sm btn-danger" onClick={() => handleDeletePackage(pkg.id)}>
                        <Trash2 size={14} />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h3 className="card-title" style={{ marginBottom: '0.5rem' }}>PDF Document Designer</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '0.75rem' }}>
          Design registration forms and payment receipts. Receipt designer supports customer package fields from registration profile.
        </p>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link to="/pdf-designer" className="btn btn-primary btn-sm">Registration Form Designer</Link>
          <Link to="/pdf-designer?type=invoice" className="btn btn-secondary btn-sm">Payment Receipt Designer</Link>
        </div>
      </div>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: '1rem' }}>Change Password</h3>
        <form onSubmit={handleChangePassword} style={{ maxWidth: 400 }}>
          <div className="form-group">
            <label>Current Password</label>
            <input type="password" className="form-control" value={passwordForm.currentPassword} onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })} required />
          </div>
          <div className="form-group">
            <label>New Password</label>
            <input type="password" className="form-control" value={passwordForm.newPassword} onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} required minLength={6} />
          </div>
          <div className="form-group">
            <label>Confirm New Password</label>
            <input type="password" className="form-control" value={passwordForm.confirmPassword} onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} required />
          </div>
          <button type="submit" className="btn btn-primary"><Save size={16} /> Update Password</button>
        </form>
      </div>

      {showPkgForm && (
        <div className="modal-overlay" onClick={resetPkgForm}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingPkg ? 'Edit Package' : 'Add Package'}</h2>
              <button className="modal-close" onClick={resetPkgForm}><X size={18} /></button>
            </div>
            <div className="form-group">
              <label>Package Name</label>
              <input className="form-control" value={pkgForm.name} onChange={(e) => setPkgForm({ ...pkgForm, name: e.target.value })} required />
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea className="form-control" rows={2} value={pkgForm.description} onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })} />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Monthly Fee (PKR)</label>
                <input type="number" min="0" className="form-control" value={pkgForm.default_monthly_fee} onChange={(e) => setPkgForm({ ...pkgForm, default_monthly_fee: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Duration (months)</label>
                <input type="number" min="1" className="form-control" value={pkgForm.duration_months} onChange={(e) => setPkgForm({ ...pkgForm, duration_months: e.target.value })} />
              </div>
            </div>
            {editingPkg && (
              <div className="form-group">
                <label><input type="checkbox" checked={pkgForm.is_active} onChange={(e) => setPkgForm({ ...pkgForm, is_active: e.target.checked })} /> Active</label>
              </div>
            )}
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={resetPkgForm}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSavePackage}><Save size={16} /> {editingPkg ? 'Update' : 'Create'}</button>
            </div>
          </div>
        </div>
      )}

      {showFieldForm && (
        <div className="modal-overlay" onClick={resetFieldForm}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingField ? 'Edit Field' : 'Add Custom Field'}</h2>
              <button className="modal-close" onClick={resetFieldForm}><X size={18} /></button>
            </div>

            <div className="form-group">
              <label>Field Name (internal key)</label>
              <input className="form-control" value={fieldForm.field_name} onChange={(e) => setFieldForm({ ...fieldForm, field_name: e.target.value.replace(/\s/g, '_').toLowerCase() })} disabled={!!editingField} placeholder="e.g. emergency_contact" />
            </div>
            <div className="form-group">
              <label>Field Label (display name)</label>
              <input className="form-control" value={fieldForm.field_label} onChange={(e) => setFieldForm({ ...fieldForm, field_label: e.target.value })} placeholder="e.g. Emergency Contact" />
            </div>
            <div className="form-group">
              <label>Field Type</label>
              <select className="form-control" value={fieldForm.field_type} onChange={(e) => setFieldForm({ ...fieldForm, field_type: e.target.value })}>
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="email">Email</option>
                <option value="tel">Phone</option>
                <option value="date">Date</option>
                <option value="textarea">Text Area</option>
                <option value="select">Dropdown</option>
                <option value="checkbox">Checkbox</option>
              </select>
            </div>
            {fieldForm.field_type === 'select' && (
              <div className="form-group">
                <label>Options (comma-separated)</label>
                <input className="form-control" value={fieldForm.field_options} onChange={(e) => setFieldForm({ ...fieldForm, field_options: e.target.value })} placeholder="Option 1, Option 2, Option 3" />
              </div>
            )}
            <div className="form-row">
              <div className="form-group">
                <label>Display Order</label>
                <input type="number" className="form-control" value={fieldForm.display_order} onChange={(e) => setFieldForm({ ...fieldForm, display_order: parseInt(e.target.value, 10) || 0 })} />
              </div>
              <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem' }}>
                <input type="checkbox" id="required" checked={fieldForm.is_required} onChange={(e) => setFieldForm({ ...fieldForm, is_required: e.target.checked })} />
                <label htmlFor="required">Required field</label>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={resetFieldForm}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSaveField}>
                <Save size={16} /> {editingField ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
