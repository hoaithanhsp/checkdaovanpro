import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  RefreshCw,
  LogOut,
  Copy,
  Check,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  UserPlus,
  LogIn,
} from 'lucide-react';
import {
  checkDaoVanAuthService,
  AuthSnapshot,
  PaymentOrderInfo,
  APP_PRICE,
  PAYMENT_INFO,
  buildVietQrUrl,
  buildSepayQrUrl,
  formatVnd,
  findLegacyVipAccount,
  translateFirebaseAuthError,
} from '../services/checkDaoVanAuthService';

interface LoginPageProps {
  auth: AuthSnapshot;
}

type FormMode = 'login' | 'signup';

const GoogleIcon: React.FC = () => (
  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28a12 12 0 0 0 0 10.78l4-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
    />
  </svg>
);

const LoginPage: React.FC<LoginPageProps> = ({ auth }) => {
  const [formMode, setFormMode] = useState<FormMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const [order, setOrder] = useState<PaymentOrderInfo | null>(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [qrFallbackStep, setQrFallbackStep] = useState<0 | 1 | 2>(0);
  const [checkingNow, setCheckingNow] = useState(false);
  const [checkNotice, setCheckNotice] = useState('');
  const [justPaid, setJustPaid] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopy = useCallback(async (text: string, fieldKey: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // Ignore
      }
      document.body.removeChild(ta);
    }
    setCopiedField(fieldKey);
    setTimeout(() => {
      setCopiedField((cur) => (cur === fieldKey ? null : cur));
    }, 1800);
  }, []);

  const initOrder = useCallback(async (forceNew = false) => {
    setOrderLoading(true);
    setOrderError('');
    setCheckNotice('');
    setQrFallbackStep(0);
    try {
      const nextOrder = await checkDaoVanAuthService.createOrReuseOrder(forceNew);
      setOrder(nextOrder);
    } catch (err: any) {
      console.error('[CheckDaoVan QR] Lỗi tạo đơn:', err);
      setOrderError(
        err?.message || 'Không tạo được mã đơn thanh toán. Vui lòng kiểm tra kết nối mạng rồi thử lại.'
      );
    } finally {
      setOrderLoading(false);
    }
  }, []);

  useEffect(() => {
    if (auth.firebaseUser && !auth.unlocked && !auth.checkingLicense && !auth.revoked) {
      void initOrder(false);
    } else {
      setOrder(null);
      checkDaoVanAuthService.stopOrderWatch();
    }
  }, [auth.firebaseUser?.uid, auth.unlocked, auth.checkingLicense, auth.revoked, initOrder]);

  useEffect(() => {
    if (!order || auth.unlocked) return;

    const unsub = checkDaoVanAuthService.watchOrder(order.orderCode, () => {
      setJustPaid(true);
      void checkDaoVanAuthService.checkPaymentNow(order.orderCode);
    });

    const interval = setInterval(() => {
      void checkDaoVanAuthService.checkPaymentNow(order.orderCode).then((r) => {
        if (r.paid) setJustPaid(true);
      });
    }, 5000);

    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [order, auth.unlocked]);

  const handleGoogleSignIn = async () => {
    setError('');
    setInfoMsg('');
    setIsGoogleLoading(true);
    try {
      await checkDaoVanAuthService.signInGoogle();
    } catch (err: any) {
      const msg = translateFirebaseAuthError(err);
      if (msg) setError(msg);
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = identifier.trim();
    if (!cleanId || !password) return;

    setIsSubmitting(true);
    setError('');
    setInfoMsg('');

    try {
      if (formMode === 'login') {
        const legacyVip = findLegacyVipAccount(cleanId, password);
        if (legacyVip) {
          checkDaoVanAuthService.loginLegacyAccount(legacyVip);
          return;
        }
        await checkDaoVanAuthService.signInEmail(cleanId, password);
      } else {
        if (password.length < 6) {
          setError('Mật khẩu cần tối thiểu 6 ký tự.');
          setIsSubmitting(false);
          return;
        }
        await checkDaoVanAuthService.signUpEmail(cleanId, password);
      }
    } catch (err: any) {
      const msg = translateFirebaseAuthError(err);
      if (msg) setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    const email = identifier.trim();
    if (!email || !email.includes('@')) {
      setError('Vui lòng nhập Email vào ô phía trên trước khi bấm Quên mật khẩu.');
      return;
    }
    setError('');
    setInfoMsg('');
    setIsSubmitting(true);
    try {
      await checkDaoVanAuthService.resetPassword(email);
      setInfoMsg(`Đã gửi liên kết đặt lại mật khẩu đến ${email}. Vui lòng kiểm tra hộp thư (kể cả mục Spam).`);
    } catch (err: any) {
      setError(translateFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckPaymentNow = async () => {
    if (!order || checkingNow) return;
    setCheckingNow(true);
    setCheckNotice('');
    try {
      const res = await checkDaoVanAuthService.checkPaymentNow(order.orderCode);
      if (res.paid) {
        setJustPaid(true);
        setCheckNotice('Thanh toán thành công! Đang mở khóa Check Đạo Văn Pro...');
      } else {
        setCheckNotice('Chưa thấy giao dịch mới. Nếu bạn vừa chuyển khoản, vui lòng đợi 3–5 giây rồi bấm kiểm tra lại.');
      }
    } catch {
      setCheckNotice('Không kiểm tra được lúc này. Vui lòng thử lại sau vài giây.');
    } finally {
      setCheckingNow(false);
    }
  };

  const handleSignOut = async () => {
    setError('');
    setInfoMsg('');
    setCheckNotice('');
    setOrder(null);
    await checkDaoVanAuthService.signOut();
  };

  const qrImageSrc = order
    ? qrFallbackStep === 0
      ? buildVietQrUrl(order.orderCode, order.amount)
      : qrFallbackStep === 1
      ? buildSepayQrUrl(order.orderCode, order.amount)
      : PAYMENT_INFO.offlineQrFallback
    : PAYMENT_INFO.offlineQrFallback;

  if (auth.firebaseUser && !auth.unlocked) {
    const userLabel = auth.firebaseUser.email || auth.firebaseUser.displayName || 'Tài khoản';
    const userInitial = (auth.firebaseUser.displayName || auth.firebaseUser.email || 'G')[0].toUpperCase();

    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900">
        <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-purple-200/40 overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center shrink-0">
                <Sparkles className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-black leading-tight">Kích hoạt CHECK ĐẠO VĂN PRO</h1>
                <p className="text-white/85 text-xs mt-0.5">
                  Thanh toán 1 lần · Dùng vĩnh viễn theo tài khoản · Tự mở khóa 24/7
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 bg-white/15 backdrop-blur-sm rounded-xl px-3 py-1.5 self-start sm:self-auto">
              {auth.firebaseUser.photoURL ? (
                <img
                  src={auth.firebaseUser.photoURL}
                  alt={userLabel}
                  className="w-6 h-6 rounded-full border border-white/40"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-white/25 text-white text-xs font-bold flex items-center justify-center">
                  {userInitial}
                </div>
              )}
              <span className="text-xs font-medium max-w-[170px] truncate" title={userLabel}>
                {userLabel}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="ml-1 p-1 rounded-lg hover:bg-white/20 transition-colors"
                title="Đăng xuất / Đổi tài khoản"
              >
                <LogOut size={14} />
              </button>
            </div>
          </div>

          <div className="p-6 text-gray-800">
            {auth.checkingLicense ? (
              <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
                <Loader2 className="w-9 h-9 text-purple-600 animate-spin" />
                <p className="text-sm font-medium text-gray-700">Đang kiểm tra bản quyền tài khoản...</p>
              </div>
            ) : auth.revoked ? (
              <div className="py-8 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-gray-900">Tài khoản đã bị tạm thu hồi quyền truy cập</h2>
                  <p className="text-sm text-gray-600">
                    Vui lòng liên hệ hỗ trợ để kiểm tra lại trạng thái bản quyền cho tài khoản <strong>{userLabel}</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-4 py-2 rounded-xl border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Đăng xuất
                </button>
                <p className="text-xs text-gray-400">
                  Cần hỗ trợ?{' '}
                  <a
                    href={PAYMENT_INFO.zaloUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-purple-600 hover:underline font-medium"
                  >
                    Zalo {PAYMENT_INFO.zaloPhone}
                  </a>
                </p>
              </div>
            ) : justPaid ? (
              <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <h2 className="text-xl font-bold text-emerald-700">Kích hoạt bản quyền thành công!</h2>
                <p className="text-sm text-gray-600">Đang mở ứng dụng Check Đạo Văn Pro...</p>
              </div>
            ) : orderLoading ? (
              <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
                <Loader2 className="w-9 h-9 text-purple-600 animate-spin" />
                <p className="text-sm font-medium text-gray-700">Đang khởi tạo mã QR chuyển khoản tự động...</p>
              </div>
            ) : orderError ? (
              <div className="py-8 text-center space-y-4">
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                  {orderError}
                </div>
                <button
                  type="button"
                  onClick={() => void initOrder(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-sm"
                >
                  <RefreshCw size={16} />
                  Thử tạo lại mã QR
                </button>
              </div>
            ) : order ? (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
                  <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    Đang chờ thanh toán tự động (3–5 giây)...
                  </div>
                  <span className="text-xs font-bold text-purple-700 bg-white border border-purple-200 px-2.5 py-1 rounded-full self-start sm:self-auto">
                    Gói vĩnh viễn: {formatVnd(order.amount)}
                  </span>
                </div>

                <p className="text-sm text-gray-600 text-center sm:text-left">
                  Quét mã QR chuyển khoản — bản quyền tự kích hoạt ngay khi nhận tiền.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
                  <div className="flex flex-col items-center bg-slate-50 border border-slate-200 rounded-2xl p-4">
                    <div className="bg-white p-2 rounded-xl shadow-sm border border-gray-100">
                      <img
                        src={qrImageSrc}
                        alt={`Mã VietQR thanh toán ${order.orderCode}`}
                        className="w-56 h-56 sm:w-60 sm:h-60 object-contain rounded-lg"
                        onError={() => {
                          setQrFallbackStep((prev) => (prev < 2 ? ((prev + 1) as 0 | 1 | 2) : prev));
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-gray-500 mt-2.5 text-center">
                      Mở app Ngân hàng bất kỳ để quét mã (đã điền sẵn số tiền & nội dung)
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="bg-gray-50 border border-gray-200 rounded-xl divide-y divide-gray-200 text-sm">
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-gray-500 text-xs">Ngân hàng</span>
                        <span className="font-semibold text-gray-900">{PAYMENT_INFO.bankName}</span>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-gray-500 text-xs">Chủ tài khoản</span>
                        <span className="font-semibold text-gray-900">{PAYMENT_INFO.accountName}</span>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-gray-500 text-xs">Số tài khoản</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-gray-900">{PAYMENT_INFO.accountNo}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(PAYMENT_INFO.accountNo, 'stk')}
                            className="p-1 rounded-md hover:bg-gray-200 text-gray-500 hover:text-gray-800 transition-colors"
                            title="Sao chép số tài khoản"
                          >
                            {copiedField === 'stk' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                          </button>
                        </div>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-gray-500 text-xs">Số tiền</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-purple-700 text-base">{formatVnd(order.amount)}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(String(order.amount), 'amt')}
                            className="p-1 rounded-md hover:bg-gray-200 text-gray-500 hover:text-gray-800 transition-colors"
                            title="Sao chép số tiền"
                          >
                            {copiedField === 'amt' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                          </button>
                        </div>
                      </div>
                      <div className="px-3.5 py-3 flex items-center justify-between gap-2 bg-amber-50/70 rounded-b-xl">
                        <div>
                          <span className="text-amber-800 text-xs block font-medium">Nội dung CK (bắt buộc)</span>
                          <span className="font-mono font-extrabold text-amber-900 text-base tracking-wider">
                            {order.orderCode}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopy(order.orderCode, 'code')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold transition-colors"
                        >
                          {copiedField === 'code' ? (
                            <>
                              <Check size={13} className="text-emerald-700" /> Đã chép
                            </>
                          ) : (
                            <>
                              <Copy size={13} /> Sao chép
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {checkNotice && (
                      <p className="text-xs text-purple-700 bg-purple-50 border border-purple-200 rounded-lg px-3 py-2">
                        {checkNotice}
                      </p>
                    )}

                    <div className="flex gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={handleCheckPaymentNow}
                        disabled={checkingNow}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:opacity-60 text-white font-semibold text-sm shadow-sm transition-colors"
                      >
                        <RefreshCw size={15} className={checkingNow ? 'animate-spin' : ''} />
                        {checkingNow ? 'Đang kiểm tra...' : 'Kiểm tra ngay'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void initOrder(true)}
                        disabled={orderLoading}
                        className="px-4 py-2.5 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium text-sm transition-colors"
                      >
                        Tạo mã mới
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-gray-400">
                  <span className="flex items-center gap-1">
                    <ShieldCheck size={13} className="text-emerald-600" />
                    Bảo vệ bản quyền 1 thiết bị / phiên đăng nhập
                  </span>
                  <span>
                    Cần hỗ trợ?{' '}
                    <a
                      href={PAYMENT_INFO.zaloUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-purple-600 hover:underline font-medium"
                    >
                      Zalo {PAYMENT_INFO.zaloPhone}
                    </a>
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-gradient-to-br from-pink-500 to-purple-500 rounded-full opacity-20 animate-pulse" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-full opacity-20 animate-pulse" />
      </div>

      <div className="relative z-10 w-full max-w-md">
        <div className="backdrop-blur-xl bg-white/10 rounded-3xl shadow-2xl border border-white/20 overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 p-7 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-white/20 rounded-2xl mb-3 backdrop-blur-sm">
              <ShieldCheck size={34} className="text-white" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white mb-1 tracking-tight">
              <span className="bg-gradient-to-r from-yellow-200 via-pink-200 to-cyan-200 bg-clip-text text-transparent">
                CHECK ĐẠO VĂN PRO
              </span>
            </h1>
            <p className="text-white/85 text-xs sm:text-sm">
              Đăng nhập để sử dụng hoặc kích hoạt QR tự động 24/7
            </p>
          </div>

          <div className="p-6 sm:p-7 space-y-4">
            {auth.kicked && (
              <div className="p-3.5 rounded-xl bg-amber-500/20 border border-amber-300/50 text-amber-100 text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-amber-200">
                  <AlertTriangle size={15} className="shrink-0" />
                  Tài khoản vừa đăng nhập trên thiết bị khác
                </div>
                <p className="leading-relaxed">
                  Tài khoản <strong>{auth.kicked.email || 'của bạn'}</strong> vừa được mở trên{' '}
                  <strong>{auth.kicked.device}</strong>. Mỗi tài khoản chỉ dùng trên 1 thiết bị cùng lúc.
                </p>
                <button
                  type="button"
                  onClick={() => checkDaoVanAuthService.clearKickedNotice()}
                  className="underline font-medium text-amber-200"
                >
                  Đã hiểu
                </button>
              </div>
            )}

            {auth.initError && (
              <div className="p-3 bg-red-500/20 border border-red-400/40 rounded-xl text-red-100 text-xs">
                {auth.initError}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isGoogleLoading || isSubmitting}
              className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-white hover:bg-gray-50 text-gray-800 rounded-xl shadow-lg font-bold transition-all disabled:opacity-60"
            >
              {isGoogleLoading ? (
                <Loader2 size={18} className="animate-spin text-purple-600" />
              ) : (
                <GoogleIcon />
              )}
              <span>{isGoogleLoading ? 'Đang mở cửa sổ Google...' : 'Đăng nhập bằng Google'}</span>
            </button>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-white/20" />
              <span className="text-white/60 text-xs uppercase tracking-wider">Hoặc Email / TK đã cấp</span>
              <div className="flex-1 h-px bg-white/20" />
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white/10 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setFormMode('login');
                  setError('');
                  setInfoMsg('');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition-all ${
                  formMode === 'login' ? 'bg-white text-purple-700 shadow-sm' : 'text-white/75 hover:text-white'
                }`}
              >
                <LogIn size={14} />
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormMode('signup');
                  setError('');
                  setInfoMsg('');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition-all ${
                  formMode === 'signup' ? 'bg-white text-purple-700 shadow-sm' : 'text-white/75 hover:text-white'
                }`}
              >
                <UserPlus size={14} />
                Tạo tài khoản mới
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-white/90 text-xs font-medium flex items-center gap-1.5">
                  <Mail size={14} />
                  {formMode === 'login' ? 'Email hoặc Tên đăng nhập' : 'Email đăng ký'}
                </label>
                <input
                  type={formMode === 'signup' ? 'email' : 'text'}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-pink-400 text-sm"
                  placeholder={formMode === 'login' ? 'email@gmail.com' : 'Nhập email của bạn'}
                  autoComplete="username"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-white/90 text-xs font-medium flex items-center gap-1.5">
                    <Lock size={14} />
                    Mật khẩu
                  </label>
                  {formMode === 'login' && (
                    <button
                      type="button"
                      onClick={handleResetPassword}
                      className="text-xs text-cyan-200 hover:underline font-medium"
                    >
                      Quên mật khẩu?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-4 py-2.5 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-pink-400 pr-11 text-sm"
                    placeholder={formMode === 'signup' ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu'}
                    autoComplete={formMode === 'signup' ? 'new-password' : 'current-password'}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60 hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 bg-red-500/20 border border-red-400/40 rounded-xl text-red-100 text-xs">
                  {error}
                </div>
              )}

              {infoMsg && (
                <div className="p-3 bg-emerald-500/20 border border-emerald-400/40 rounded-xl text-emerald-100 text-xs">
                  {infoMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || isGoogleLoading}
                className="w-full py-3 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 text-white font-bold rounded-xl hover:from-blue-600 hover:via-purple-600 hover:to-pink-600 transition-all shadow-lg shadow-purple-500/30 disabled:opacity-60 flex items-center justify-center gap-2 text-sm sm:text-base"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Đang xử lý...
                  </>
                ) : (
                  <>
                    <Sparkles size={18} />
                    {formMode === 'login'
                      ? 'ĐĂNG NHẬP'
                      : `Tạo tài khoản & Hiện mã QR (${formatVnd(APP_PRICE)})`}
                  </>
                )}
              </button>
            </form>

            <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs text-white/85 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-cyan-200">
                <ShieldCheck size={14} className="shrink-0" />
                Kích hoạt tự động 24/7 ({formatVnd(APP_PRICE)} trọn đời)
              </div>
              <p className="text-[11px] text-white/70 leading-relaxed">
                Đăng nhập Google hoặc tạo tài khoản mới để nhận mã VietQR mở khóa tức thì sau 3–5 giây.
                Tài khoản VIP cũ vẫn đăng nhập bình thường.
              </p>
            </div>
          </div>

          <div className="px-6 py-3.5 bg-black/20 flex items-center justify-between text-xs text-white/60 border-t border-white/10">
            <span>© Trợ Lý SKKN · Trần Hoài Thanh</span>
            <a
              href={PAYMENT_INFO.zaloUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-200 hover:underline font-medium"
            >
              Zalo {PAYMENT_INFO.zaloPhone}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
