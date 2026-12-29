import React, { useRef, useState } from 'react';
import { useModalFocus } from '../utils/useModalFocus';
import {
  X,
  CheckCircle2,
  FileCheck,
  Download,
  Copy,
  Check,
  ShieldCheck,
  Sparkles,
  Printer,
  BookOpen,
  Layers,
  History,
  AlertTriangle
} from 'lucide-react';
import { BookSettings, FORMAT_DIMENSIONS, BATApproval, PaperFinish } from '../types';
import { ProofreadBar } from './ProofreadBar';

interface BATApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: BookSettings;
  batApproval: BATApproval | null;
  batHistory: BATApproval[];
  /** Empreinte de la maquette actuelle (pour signaler un BAT dépassé). */
  currentPagesHash: string;
  onSaveBAT: (approval: BATApproval) => void;
}

export const BATApprovalModal: React.FC<BATApprovalModalProps> = ({
  isOpen,
  onClose,
  settings,
  batApproval,
  batHistory,
  currentPagesHash,
  onSaveBAT,
}) => {
  const [clientName, setClientName] = useState(batApproval?.clientName || '');
  const [clientEmail, setClientEmail] = useState(batApproval?.clientEmail || '');
  const [company, setCompany] = useState(batApproval?.company || '');
  const [notes, setNotes] = useState(batApproval?.notes || '');
  const [hasAgreed, setHasAgreed] = useState(batApproval?.approved || false);
  const [editingAgain, setEditingAgain] = useState(false);
  const [copied, setCopied] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  useModalFocus(modalRef, isOpen, { onEscape: onClose });

  if (!isOpen) return null;

  const formatInfo = FORMAT_DIMENSIONS[settings.format] || FORMAT_DIMENSIONS.a5;
  const outdated = !!(
    batApproval?.approved &&
    batApproval.pagesHash &&
    batApproval.pagesHash !== currentPagesHash
  );

  const startNewValidation = () => {
    setClientName(batApproval?.clientName || '');
    setClientEmail(batApproval?.clientEmail || '');
    setCompany(batApproval?.company || '');
    setNotes(batApproval?.notes || '');
    setHasAgreed(false);
    setEditingAgain(true);
  };

  const coverWeight = settings.coverPaperWeight || settings.paperWeight || 350;
  const coverFinish = settings.coverPaperFinish || settings.paperFinish || 'matte';
  const insideWeight = settings.insidePaperWeight || settings.paperWeight || 120;
  const insideFinish = settings.insidePaperFinish || settings.paperFinish || 'matte';

  const isFourPages = settings.pageCount <= 4;

  const getFinishLabel = (finish: PaperFinish) => {
    switch (finish) {
      case 'matte': return 'Couché Mat (Soyeux sans reflet)';
      case 'glossy': return 'Couché Brillant (Haute lumière)';
      case 'kraft': return 'Kraft Naturel (Écologique & brut)';
      case 'textured': return 'Papier Vergé / Canson (Texture lin & fibres)';
    }
  };

  const getWeightDesc = (weight: number) => {
    switch (weight) {
      case 120: return 'Souple (recommandé pour intérieur)';
      case 250: return 'Semi-rigide (cartonné standard)';
      case 350: return 'Rigide de prestige (haute tenue)';
      default: return `${weight} g/m²`;
    }
  };

  const handleValidateBAT = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      alert('Veuillez renseigner votre nom pour valider le Bon À Tirer.');
      return;
    }
    if (!hasAgreed) {
      alert('Veuillez cocher la case d’accord pour valider formellement le BAT.');
      return;
    }

    const ref = `BAT-${Date.now().toString(36).toUpperCase()}`;

    const newApproval: BATApproval = {
      approved: true,
      approvedAt: new Date().toISOString(),
      clientName: clientName.trim(),
      clientEmail: clientEmail.trim(),
      company: company.trim(),
      format: settings.format,
      coverPaperWeight: coverWeight,
      coverPaperFinish: coverFinish,
      insidePaperWeight: insideWeight,
      insidePaperFinish: insideFinish,
      paperWeight: coverWeight,
      paperFinish: coverFinish,
      pageCount: settings.pageCount,
      notes: notes.trim(),
      batReference: ref,
    };

    setEditingAgain(false);
    onSaveBAT(newApproval);
  };

  const getBATCertificateText = () => {
    const dateStr = batApproval?.approvedAt
      ? new Date(batApproval.approvedAt).toLocaleString('fr-FR')
      : new Date().toLocaleString('fr-FR');

    return `=====================================================
            CERTIFICAT DE BON À TIRER (BAT)
                     MOCKZ STUDIO
=====================================================

RÉFÉRENCE BAT : ${batApproval?.batReference || 'BAT-PROD'}
DATE & HEURE  : ${dateStr}
STATUT        : BON POUR ACCORD (VALIDÉ)

--- IDENTITÉ CLIENT ---
Signataire : ${batApproval?.clientName || clientName || 'N/A'}
Société    : ${batApproval?.company || company || 'N/A'}
Email      : ${batApproval?.clientEmail || clientEmail || 'N/A'}

--- SPÉCIFICATIONS TECHNIQUES D'IMPRESSION ---
Format              : ${formatInfo.label}
Nombre de volets    : ${settings.pageCount} pages (${Math.ceil(settings.pageCount / 2)} feuilles recto/verso)

PAPIER COUVERTURE   : ${coverWeight} g/m² (${getWeightDesc(coverWeight)})
Finition Couverture : ${getFinishLabel(coverFinish)}

PAPIER INTÉRIEUR    : ${isFourPages ? 'Identique couverture (livret 4 pages plié)' : `${insideWeight} g/m² (${getWeightDesc(insideWeight)})`}
Finition Intérieure : ${isFourPages ? getFinishLabel(coverFinish) : getFinishLabel(insideFinish)}

--- REMARQUES / CONSIGNES ---
${batApproval?.notes || notes || 'Aucune remarque particulière.'}

=====================================================
Signature numérique : Validé en ligne via Mockz 3D Studio
Conforme aux spécifications transmises pour lancement en production.
=====================================================`;
  };

  const handleCopyReceipt = () => {
    navigator.clipboard.writeText(getBATCertificateText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadReceipt = () => {
    const element = document.createElement('a');
    const file = new Blob([getBATCertificateText()], { type: 'text/plain;charset=utf-8' });
    element.href = URL.createObjectURL(file);
    element.download = `BAT_${batApproval?.batReference || 'Validation'}_Mockz.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        className="bg-dark-900 border border-dark-700/80 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl shadow-black flex flex-col max-h-[90vh]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title-bat"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-dark-700/60 flex items-center justify-between bg-dark-900">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
              batApproval?.approved
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : 'bg-gold-400/10 text-gold-400 border-gold-400/20'
            }`}>
              {batApproval?.approved ? (
                <FileCheck className="w-5 h-5 text-emerald-400" />
              ) : (
                <Printer className="w-5 h-5 text-gold-400" />
              )}
            </div>
            <div>
              <h3 id="modal-title-bat" className="pz-title font-bold text-base text-dark-50 flex items-center gap-2">
                <span>Bon à tirer</span>
                {batApproval?.approved && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                    Validé
                  </span>
                )}
              </h3>
              <p className="text-xs text-dark-400">
                Validation formelle pour lancement de l'impression physique
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-dark-400 hover:text-dark-100 hover:bg-dark-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 custom-scrollbar">
          {/* Specifications Recap Box */}
          <div className="bg-dark-850/80 rounded-xl p-4 border border-dark-700/70">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-gold-400" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-gold-400">
                Spécifications d'impression retenues pour fabrication
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-dark-800/80 border border-dark-700/50">
                <span className="text-[11px] text-dark-400 block mb-0.5">Format du support</span>
                <span className="font-bold text-dark-100">{formatInfo.label}</span>
              </div>

              <div className="p-2.5 rounded-lg bg-dark-800/80 border border-dark-700/50">
                <span className="text-[11px] text-dark-400 block mb-0.5">Nombre de volets</span>
                <span className="font-bold text-dark-100">
                  {settings.pageCount} pages ({Math.ceil(settings.pageCount / 2)} feuilles)
                </span>
              </div>

              {/* Cover specs */}
              <div className="p-2.5 rounded-lg bg-dark-800/80 border border-dark-700/50">
                <div className="flex items-center gap-1.5 mb-1">
                  <BookOpen className="w-3.5 h-3.5 text-gold-400" />
                  <span className="text-[11px] text-gold-400 font-bold uppercase">Papier Couverture (4p)</span>
                </div>
                <span className="font-bold text-dark-100 font-mono block">
                  {coverWeight} g/m²
                </span>
                <span className="text-[11px] text-dark-300 block mt-0.5">
                  {getFinishLabel(coverFinish)}
                </span>
              </div>

              {/* Inside specs */}
              <div className="p-2.5 rounded-lg bg-dark-800/80 border border-dark-700/50">
                <div className="flex items-center gap-1.5 mb-1">
                  <Layers className="w-3.5 h-3.5 text-gold-400" />
                  <span className="text-[11px] text-gold-400 font-bold uppercase">Pages Intérieures</span>
                </div>
                {isFourPages ? (
                  <span className="text-[11px] text-dark-300 block">
                    Identique à la couverture (document 4 pages plié)
                  </span>
                ) : (
                  <>
                    <span className="font-bold text-dark-100 font-mono block">
                      {insideWeight} g/m²
                    </span>
                    <span className="text-[11px] text-dark-300 block mt-0.5">
                      {getFinishLabel(insideFinish)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {batApproval?.approved && !editingAgain ? (
            /* Approved State Certificate */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-emerald-300">
                    Bon Pour Accord Enregistré avec succès !
                  </h4>
                  <p className="text-xs text-dark-300 mt-1">
                    Signé par <strong className="text-dark-100">{batApproval.clientName}</strong>{' '}
                    {batApproval.company && `(${batApproval.company}) `}le{' '}
                    {new Date(batApproval.approvedAt).toLocaleString('fr-FR')}.
                  </p>
                  <p className="text-[11px] text-dark-400 mt-1 font-mono">
                    Réf : {batApproval.batReference}
                    {batApproval.revision ? ` · version ${batApproval.revision}` : ''}
                  </p>
                </div>
              </div>

              {outdated && (
                <div className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-300 flex-shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-amber-200">
                      Maquette modifiée depuis cette validation
                    </p>
                    <p className="text-[11px] text-dark-300 mt-1">
                      Les pages, titres ou visuels ont changé (empreinte validée{' '}
                      <span className="font-mono">{batApproval.pagesHash}</span>, maquette actuelle{' '}
                      <span className="font-mono">{currentPagesHash}</span>). Validez la version
                      actuelle pour conserver un historique fidèle.
                    </p>
                  </div>
                </div>
              )}

              {/* Actions for certified BAT */}
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleCopyReceipt}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-dark-800 hover:bg-dark-750 text-dark-100 border border-dark-700/80 transition-all"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Récépissé copié !' : 'Copier le Bon Pour Accord'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-gold-400 hover:bg-gold-300 text-dark-950 transition-all shadow-md shadow-gold-500/20"
                >
                  <Download className="w-4 h-4" />
                  <span>Télécharger le récépissé (.txt)</span>
                </button>
              </div>

              <button
                type="button"
                onClick={startNewValidation}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border border-gold-400/40 bg-gold-400/10 text-gold-400 hover:bg-gold-400/20 transition-all"
              >
                <History className="w-4 h-4" />
                <span>
                  {outdated ? 'Valider la version actuelle' : 'Valider une nouvelle version'}
                </span>
              </button>
            </div>
          ) : (
            /* Approval Form */
            <form onSubmit={handleValidateBAT} className="space-y-4">
              {batApproval?.approved && (
                <div className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/30 text-[11px] leading-relaxed text-amber-200">
                  Nouvelle validation : la maquette actuelle sera enregistrée comme{' '}
                  <strong>version {(batHistory[0]?.revision ?? 0) + 1}</strong> du BAT, avec son
                  empreinte et sa date.
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-dark-300 block mb-1">
                    Nom &amp; Prénom du signataire <span className="text-gold-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex: Sophie Martin"
                    className="w-full bg-dark-800 border border-dark-700/80 rounded-xl px-3 py-2 text-xs text-dark-100 focus:outline-none focus:border-gold-400"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-dark-300 block mb-1">
                    Entreprise / Organisation
                  </label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Ex: Studio ABC"
                    className="w-full bg-dark-800 border border-dark-700/80 rounded-xl px-3 py-2 text-xs text-dark-100 focus:outline-none focus:border-gold-400"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-dark-300 block mb-1">
                  Adresse e-mail (pour confirmation)
                </label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="sophie@exemple.com"
                  className="w-full bg-dark-800 border border-dark-700/80 rounded-xl px-3 py-2 text-xs text-dark-100 focus:outline-none focus:border-gold-400"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-dark-300 block mb-1">
                  Remarques ou instructions d'impression (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Tirage en 500 exemplaires avec coins arrondis..."
                  className="w-full bg-dark-800 border border-dark-700/80 rounded-xl px-3 py-2 text-xs text-dark-100 focus:outline-none focus:border-gold-400 resize-none"
                />
                <div className="mt-2">
                  <ProofreadBar text={notes} context="batNotes" onApply={setNotes} />
                </div>
              </div>

              {/* Legal Checkbox */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-dark-850/60 border border-dark-750 cursor-pointer hover:bg-dark-800/80 transition-colors">
                <input
                  type="checkbox"
                  required
                  checked={hasAgreed}
                  onChange={(e) => setHasAgreed(e.target.checked)}
                  className="mt-0.5 rounded border-dark-600 text-gold-400 focus:ring-0 cursor-pointer"
                />
                <span className="text-[11px] leading-relaxed text-dark-300">
                  <strong className="text-dark-100 font-semibold">
                    Bon pour accord définitif (BAT) :
                  </strong>{' '}
                  Je certifie avoir examiné attentivement la maquette 3D, les textes, les visuels
                  et les finitions sélectionnées (Couverture &amp; Intérieur). Cette validation autorise le lancement de la fabrication.
                </span>
              </label>

              {/* Submit Button */}
              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => (batApproval?.approved ? setEditingAgain(false) : onClose())}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-dark-800 hover:bg-dark-750 text-dark-300 transition-colors"
                >
                  {batApproval?.approved ? 'Revenir au certificat' : 'Continuer la relecture'}
                </button>

                <button
                  type="submit"
                  disabled={!hasAgreed || !clientName.trim()}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:pointer-events-none text-dark-950 transition-all shadow-lg shadow-emerald-500/20 active:scale-95"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Signer &amp; Valider le BAT</span>
                </button>
              </div>
            </form>
          )}

          {/* Historique des validations BAT */}
          <div className="pt-3 border-t border-dark-700/60">
            <div className="flex items-center gap-2 mb-2">
              <History className="w-4 h-4 text-gold-400" aria-hidden="true" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-gold-400">
                Historique des BAT
              </h4>
              <span className="ml-auto text-[11px] text-dark-400">
                {batHistory.length} validation{batHistory.length > 1 ? 's' : ''}
              </span>
            </div>
            {batHistory.length === 0 ? (
              <p className="text-[11px] text-dark-400">
                Aucune validation enregistrée pour l’instant.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {batHistory.map((entry, i) => {
                  const isCurrent =
                    !!batApproval &&
                    entry.approvedAt === batApproval.approvedAt &&
                    entry.batReference === batApproval.batReference;
                  return (
                    <li
                      key={`${entry.batReference || 'bat'}-${entry.approvedAt}-${i}`}
                      className={`rounded-xl border px-3 py-2 ${
                        isCurrent
                          ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                          : 'border-dark-700/70 bg-dark-850/70'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-[11px] font-bold text-dark-100">
                          Version {entry.revision ?? batHistory.length - i}
                        </span>
                        {isCurrent && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                            Actuelle
                          </span>
                        )}
                        <span className="text-[10px] text-dark-400 font-mono">
                          {new Date(entry.approvedAt).toLocaleString('fr-FR')}
                        </span>
                      </div>
                      <p className="text-[11px] text-dark-300 mt-0.5 truncate">
                        {entry.clientName}
                        {entry.company ? ` · ${entry.company}` : ''} · {entry.pageCount} pages ·{' '}
                        {FORMAT_DIMENSIONS[entry.format]?.label || entry.format}
                      </p>
                      <p className="text-[10px] text-dark-500 font-mono truncate">
                        {entry.batReference || '—'} · empreinte {entry.pagesHash || '—'}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
