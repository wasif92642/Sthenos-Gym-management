import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileText, Save, Eye, Upload, Trash2, Type, Image, Minus,
  AlignLeft, Volume2, VolumeX, ZoomIn, ZoomOut, RotateCcw,
} from 'lucide-react';
import { templateAPI } from '../services/api';
import { useFeeAlerts } from '../context/FeeAlertContext';
import toast from 'react-hot-toast';
import './PdfDesigner.css';

const ELEMENT_TYPES = [
  { type: 'static_text', label: 'Static Text', icon: Type },
  { type: 'field', label: 'Registration Field', icon: FileText },
  { type: 'logo', label: 'Logo', icon: Image },
  { type: 'line', label: 'Line', icon: Minus },
  { type: 'divider', label: 'Divider', icon: Minus },
];

const PAGE_SIZES = {
  registration: { size: 'A4', width: 595, height: 842 },
  invoice: { size: '4inch', width: 288, height: 400 },
};

function newElement(type, x = 50, y = 50, fieldKey = '', label = '') {
  return {
    id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    x,
    y,
    width: type === 'logo' ? 80 : 250,
    height: type === 'logo' ? 80 : undefined,
    fontSize: 10,
    fontWeight: 'normal',
    align: 'left',
    content: type === 'static_text' ? 'Enter text' : '',
    fieldKey,
    label,
    showLabel: true,
    color: '#333333',
  };
}

export default function PdfDesigner() {
  const [searchParams] = useSearchParams();
  const initialType = searchParams.get('type') === 'invoice' ? 'invoice' : 'registration';
  const { soundEnabled, toggleSound, stopSound } = useFeeAlerts();
  const [templateType, setTemplateType] = useState(initialType);
  const [templateName, setTemplateName] = useState(
    initialType === 'invoice' ? 'My Payment Receipt' : 'My Registration Form'
  );
  const [layout, setLayout] = useState(null);
  const [logoPath, setLogoPath] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  const [availableFields, setAvailableFields] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [activeTemplateId, setActiveTemplateId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(null);
  const [zoom, setZoom] = useState(0.75);
  const canvasRef = useRef(null);
  const dragOffset = useRef({ x: 0, y: 0 });

  const pageConfig = PAGE_SIZES[templateType];
  const scale = zoom;
  const canvasW = pageConfig.width * scale;
  const canvasH = pageConfig.height * scale;

  const zoomIn = () => setZoom((z) => Math.min(1.5, Math.round((z + 0.1) * 10) / 10));
  const zoomOut = () => setZoom((z) => Math.max(0.4, Math.round((z - 0.1) * 10) / 10));
  const resetZoom = () => setZoom(0.75);

  const loadDefaults = useCallback(async () => {
    const [defaultsRes, fieldsRes, templatesRes] = await Promise.all([
      templateAPI.getDefaults(templateType),
      templateAPI.getFields(templateType),
      templateAPI.getAll(templateType),
    ]);
    setLayout(defaultsRes.data.data);
    setAvailableFields(fieldsRes.data.data);
    setTemplates(templatesRes.data.data);
    const active = templatesRes.data.data.find((t) => t.is_active);
    if (active) {
      setActiveTemplateId(active.id);
      const full = await templateAPI.getById(active.id);
      const t = full.data.data;
      setLayout(typeof t.layout === 'string' ? JSON.parse(t.layout) : t.layout);
      setTemplateName(t.name);
      setLogoPath(t.logo_path);
      if (t.logo_path) setLogoPreview(`/uploads/${t.logo_path}`);
    }
  }, [templateType]);

  useEffect(() => { loadDefaults().catch(() => toast.error('Failed to load designer')); }, [loadDefaults]);

  const selectedEl = layout?.elements?.find((e) => e.id === selectedId);

  const addElement = (type, fieldKey = '', label = '') => {
    const y = 50 + (layout?.elements?.length || 0) * 22;
    const el = newElement(type, 50, y, fieldKey, label);
    setLayout((prev) => ({
      ...prev,
      elements: [...(prev?.elements || []), el],
    }));
    setSelectedId(el.id);
  };

  const updateElement = (id, updates) => {
    setLayout((prev) => ({
      ...prev,
      elements: prev.elements.map((e) => (e.id === id ? { ...e, ...updates } : e)),
    }));
  };

  const deleteElement = (id) => {
    setLayout((prev) => ({
      ...prev,
      elements: prev.elements.filter((e) => e.id !== id),
    }));
    if (selectedId === id) setSelectedId(null);
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('logo', file);
    try {
      const res = await templateAPI.uploadLogo(formData);
      setLogoPath(res.data.data.logo_path);
      setLogoPreview(URL.createObjectURL(file));
      toast.success('Logo uploaded');
    } catch {
      toast.error('Logo upload failed');
    }
  };

  const handleSave = async (setActive = false) => {
    setSaving(true);
    try {
      const payload = {
        name: templateName,
        template_type: templateType,
        page_size: pageConfig.size,
        layout,
        logo_path: logoPath,
        is_active: setActive,
      };

      if (activeTemplateId) {
        await templateAPI.update(activeTemplateId, payload);
        toast.success(setActive ? 'Template saved & activated' : 'Template updated');
      } else {
        const res = await templateAPI.create(payload);
        setActiveTemplateId(res.data.data.id);
        toast.success('Template created');
      }
      loadDefaults();
    } catch {
      toast.error('Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = async () => {
    try {
      const res = await templateAPI.preview({
        layout,
        page_size: pageConfig.size,
        logo_path: logoPath,
        template_type: templateType,
      });
      window.open(res.data.data.previewUrl, '_blank');
    } catch {
      toast.error('Preview failed');
    }
  };

  const handleCanvasMouseDown = (e, el) => {
    e.stopPropagation();
    setSelectedId(el.id);
    const rect = canvasRef.current.getBoundingClientRect();
    dragOffset.current = {
      x: e.clientX - rect.left - el.x * scale,
      y: e.clientY - rect.top - el.y * scale,
    };
    setDragging(el.id);
  };

  const handleCanvasMouseMove = useCallback((e) => {
    if (!dragging || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.round((e.clientX - rect.left - dragOffset.current.x) / scale));
    const y = Math.max(0, Math.round((e.clientY - rect.top - dragOffset.current.y) / scale));
    updateElement(dragging, { x, y });
  }, [dragging, scale]);

  const handleCanvasMouseUp = () => setDragging(null);

  useEffect(() => {
    if (dragging) {
      window.addEventListener('mousemove', handleCanvasMouseMove);
      window.addEventListener('mouseup', handleCanvasMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleCanvasMouseMove);
        window.removeEventListener('mouseup', handleCanvasMouseUp);
      };
    }
  }, [dragging, handleCanvasMouseMove]);

  const renderElementPreview = (el) => {
    const style = {
      left: el.x * scale,
      top: el.y * scale,
      width: el.width ? el.width * scale : 'auto',
      fontSize: (el.fontSize || 10) * scale * 0.85,
      fontWeight: el.fontWeight,
      textAlign: el.align,
      color: el.color,
    };

    let content = el.content;
    if (el.type === 'field') {
      content = el.showLabel !== false && el.label
        ? `${el.label}: [${el.fieldKey}]`
        : `[${el.fieldKey}]`;
    }
    if (el.type === 'logo') {
      return (
        <div
          key={el.id}
          className={`designer-element ${selectedId === el.id ? 'selected' : ''}`}
          style={{ ...style, height: (el.height || 80) * scale }}
          onMouseDown={(e) => handleCanvasMouseDown(e, el)}
        >
          {logoPreview ? (
            <img src={logoPreview} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          ) : (
            <div className="logo-placeholder">LOGO</div>
          )}
        </div>
      );
    }
    if (el.type === 'line' || el.type === 'divider') {
      return (
        <div
          key={el.id}
          className={`designer-element line-el ${selectedId === el.id ? 'selected' : ''}`}
          style={{ ...style, height: 2, background: el.color || '#ccc' }}
          onMouseDown={(e) => handleCanvasMouseDown(e, el)}
        />
      );
    }

    return (
      <div
        key={el.id}
        className={`designer-element ${selectedId === el.id ? 'selected' : ''}`}
        style={style}
        onMouseDown={(e) => handleCanvasMouseDown(e, el)}
      >
        {content}
      </div>
    );
  };

  if (!layout) return <div className="page"><div className="spinner" /></div>;

  return (
    <div className="page pdf-designer">
      <div className="page-header">
        <h1><FileText size={28} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />
          {templateType === 'invoice' ? 'Payment Receipt Designer' : 'Registration Form Designer'}
        </h1>
        <p>Drag elements, bind customer package fields from registration profile, upload logo, save & activate</p>
      </div>

      <div className="designer-toolbar card">
        <div className="toolbar-row">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Document Type</label>
            <select className="form-control" value={templateType} onChange={(e) => {
              setTemplateType(e.target.value);
              setTemplateName(e.target.value === 'invoice' ? 'My Payment Receipt' : 'My Registration Form');
            }}>
              <option value="registration">Registration Form (A4)</option>
              <option value="invoice">Payment Receipt (4 inch thermal)</option>
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0, flex: 1 }}>
            <label>Template Name</label>
            <input className="form-control" value={templateName} onChange={(e) => setTemplateName(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Logo</label>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> Upload
              <input type="file" accept="image/*" hidden onChange={handleLogoUpload} />
            </label>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={toggleSound} title="Toggle alert sound">
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button className="btn btn-secondary btn-sm" onClick={stopSound} title="Stop/mute alert sound">
            Mute Alerts
          </button>
        </div>
        <div className="toolbar-actions">
          <button className="btn btn-secondary btn-sm" onClick={handlePreview}><Eye size={16} /> Preview PDF</button>
          <button className="btn btn-secondary btn-sm" onClick={() => handleSave(false)} disabled={saving}><Save size={16} /> Save</button>
          <button className="btn btn-primary btn-sm" onClick={() => handleSave(true)} disabled={saving}><Save size={16} /> Save & Activate</button>
        </div>
      </div>

      <div className="designer-workspace">
        <div className="designer-palette card">
          <h3>Add Elements</h3>
          <p className="palette-hint">Click to add to canvas, then drag to position</p>
          {ELEMENT_TYPES.map(({ type, label, icon: Icon }) => (
            <button key={type} className="palette-item" onClick={() => addElement(type)}>
              <Icon size={16} /> {label}
            </button>
          ))}

          <h3 style={{ marginTop: '1.25rem' }}>
            {templateType === 'invoice' ? 'Receipt Fields (from customer profile)' : 'Registration Fields'}
          </h3>
          <div className="field-list">
            {availableFields.map((f) => (
              <button
                key={f.key}
                className="palette-item field-item"
                onClick={() => addElement('field', f.key, f.label)}
              >
                <AlignLeft size={14} /> {f.label}
              </button>
            ))}
          </div>

          {templates.length > 0 && (
            <>
              <h3 style={{ marginTop: '1.25rem' }}>Saved Templates</h3>
              {templates.map((t) => (
                <button
                  key={t.id}
                  className={`palette-item ${t.is_active ? 'active-template' : ''}`}
                  onClick={async () => {
                    const res = await templateAPI.getById(t.id);
                    const tmpl = res.data.data;
                    setActiveTemplateId(tmpl.id);
                    setTemplateName(tmpl.name);
                    setLayout(typeof tmpl.layout === 'string' ? JSON.parse(tmpl.layout) : tmpl.layout);
                    setLogoPath(tmpl.logo_path);
                    setLogoPreview(tmpl.logo_path ? `/uploads/${tmpl.logo_path}` : null);
                  }}
                >
                  {t.name} {t.is_active ? '✓' : ''}
                </button>
              ))}
            </>
          )}
        </div>

        <div className="designer-canvas-wrap card">
          <div className="designer-zoom-bar">
            <button type="button" className="btn btn-sm btn-secondary" onClick={zoomOut} title="Zoom out"><ZoomOut size={16} /></button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" className="btn btn-sm btn-secondary" onClick={zoomIn} title="Zoom in"><ZoomIn size={16} /></button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={resetZoom} title="Reset zoom"><RotateCcw size={14} /></button>
          </div>
          <div
            ref={canvasRef}
            className="designer-canvas"
            style={{ width: canvasW, height: canvasH }}
            onClick={() => setSelectedId(null)}
          >
            {layout.elements?.map(renderElementPreview)}
          </div>
        </div>

        <div className="designer-properties card">
          <h3>Properties</h3>
          {selectedEl ? (
            <>
              <p className="prop-type">Type: <strong>{selectedEl.type}</strong></p>

              {selectedEl.type === 'static_text' && (
                <div className="form-group">
                  <label>Text Content</label>
                  <textarea className="form-control" rows={3} value={selectedEl.content} onChange={(e) => updateElement(selectedEl.id, { content: e.target.value })} />
                </div>
              )}

              {selectedEl.type === 'field' && (
                <>
                  <div className="form-group">
                    <label>Field</label>
                    <select className="form-control" value={selectedEl.fieldKey} onChange={(e) => {
                      const f = availableFields.find((af) => af.key === e.target.value);
                      updateElement(selectedEl.id, { fieldKey: e.target.value, label: f?.label || e.target.value });
                    }}>
                      {availableFields.map((f) => (
                        <option key={f.key} value={f.key}>{f.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label><input type="checkbox" checked={selectedEl.showLabel !== false} onChange={(e) => updateElement(selectedEl.id, { showLabel: e.target.checked })} /> Show label</label>
                  </div>
                </>
              )}

              <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="form-group">
                  <label>X</label>
                  <input type="number" className="form-control" value={selectedEl.x} onChange={(e) => updateElement(selectedEl.id, { x: parseInt(e.target.value, 10) || 0 })} />
                </div>
                <div className="form-group">
                  <label>Y</label>
                  <input type="number" className="form-control" value={selectedEl.y} onChange={(e) => updateElement(selectedEl.id, { y: parseInt(e.target.value, 10) || 0 })} />
                </div>
              </div>

              {(selectedEl.type === 'static_text' || selectedEl.type === 'field') && (
                <>
                  <div className="form-group">
                    <label>Font Size</label>
                    <input type="number" className="form-control" value={selectedEl.fontSize || 10} onChange={(e) => updateElement(selectedEl.id, { fontSize: parseInt(e.target.value, 10) || 10 })} />
                  </div>
                  <div className="form-group">
                    <label>Align</label>
                    <select className="form-control" value={selectedEl.align || 'left'} onChange={(e) => updateElement(selectedEl.id, { align: e.target.value })}>
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label><input type="checkbox" checked={selectedEl.fontWeight === 'bold'} onChange={(e) => updateElement(selectedEl.id, { fontWeight: e.target.checked ? 'bold' : 'normal' })} /> Bold</label>
                  </div>
                </>
              )}

              {selectedEl.type === 'logo' && (
                <div className="form-group">
                  <label>Width</label>
                  <input type="number" className="form-control" value={selectedEl.width || 80} onChange={(e) => updateElement(selectedEl.id, { width: parseInt(e.target.value, 10) || 80 })} />
                </div>
              )}

              <button className="btn btn-danger btn-sm" onClick={() => deleteElement(selectedEl.id)}>
                <Trash2 size={14} /> Remove Element
              </button>
            </>
          ) : (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Select an element on the canvas to edit its properties.</p>
          )}
        </div>
      </div>
    </div>
  );
}
