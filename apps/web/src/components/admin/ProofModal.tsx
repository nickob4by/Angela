import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { getStoredToken } from '../../lib/api';

export function ProofModal({
  proofKey,
  patientName,
  referenceCode,
  paymentReference,
  onClose,
}: {
  proofKey: string | null;
  patientName: string;
  referenceCode: string;
  paymentReference: string;
  onClose: () => void;
}) {
  const [imageUrl, setImageUrl] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!proofKey) return;
    let revoked = false;
    let objectUrl = '';
    setLoading(true);
    setError('');

    const token = getStoredToken();
    const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

    fetch(`/api/admin/proofs/${encodeURIComponent(proofKey)}`, {
      credentials: 'include',
      headers,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load payment proof.');
        const blob = await res.blob();
        if (revoked) return;
        objectUrl = URL.createObjectURL(blob);
        setImageUrl(objectUrl);
      })
      .catch((err: Error) => {
        if (!revoked) setError(err.message);
      })
      .finally(() => {
        if (!revoked) setLoading(false);
      });

    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [proofKey]);

  if (!proofKey) return null;

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-white p-4 text-[#1a1621] shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#ece5f5] pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#603890]">
              Proof of Payment
            </p>
            <h3 className="text-base font-semibold">
              {patientName} · <span className="font-mono">{referenceCode}</span>
            </h3>
            {paymentReference && (
              <p className="text-xs text-[#675f73]">Ref #: {paymentReference}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6def2] text-[#4f475b] hover:bg-[#f1ebf8]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex min-h-[260px] items-center justify-center overflow-hidden rounded-2xl bg-[#f5f2f9]">
          {loading ? (
            <Loader2 className="h-6 w-6 animate-spin text-[#603890]" />
          ) : error ? (
            <p className="p-4 text-sm text-rose-700">{error}</p>
          ) : (
            <img
              src={imageUrl}
              alt={`Proof of payment for ${referenceCode}`}
              className="max-h-[65vh] w-full object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
}
