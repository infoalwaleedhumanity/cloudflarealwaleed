'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  CheckCircle, Copy, Check, Briefcase, CreditCard, AlertCircle, 
  ChevronDown, Landmark, Landmark as BankIcon, User, Lock, ArrowRight, ShieldCheck, FileText, 
  Sparkles, Coins, Globe, MapPin, Heart, Home, Car, Search, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';
import { SEO } from '@/components/SEO';
import PhoneInput from '@/components/PhoneInput';
import NationalitySelect from '@/components/NationalitySelect';
import WhatsAppSupport from '@/components/WhatsAppSupport';
import Link from 'next/link';
import { CountryCode } from 'libphonenumber-js';
import { 
  validateFullName, 
  validateIdNumber, 
  validatePhone, 
  validateMaritalStatus, 
  validateCountry, 
  validateCity, 
  validateRequestType, 
  validateBankName, 
  validateIban, 
  validateDescription,
  validateFullApplication,
  resolveCountryCode,
  getAllCountries,
  POPULAR_COUNTRIES,
  type GlobalCountry
} from '@/lib/validation';

export default function ApplyPage() {
  const [submitted, setSubmitted] = useState(false);
  const [serverTrackingNum, setServerTrackingNum] = useState('');
  const [localTrackingNum] = useState(
    `WF-${Math.floor(10000000 + Math.random() * 90000000)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`
  );
  const displayTrackingNum = serverTrackingNum || localTrackingNum;

  const [copied, setCopied] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  
  // Modal for Active Application Duplicate Prevention
  const [activeAppModal, setActiveAppModal] = useState<{
    isOpen: boolean;
    message: string;
    trackingNumber?: string;
    status?: string;
    createdAt?: string;
  } | null>(null);

  // Custom dropdowns state
  const [isBankDropdownOpen, setIsBankDropdownOpen] = useState(false);
  const [isMaritalDropdownOpen, setIsMaritalDropdownOpen] = useState(false);
    
  const dropdownRef = useRef<HTMLDivElement>(null);
  const maritalDropdownRef = useRef<HTMLDivElement>(null);

  // Debounce & AbortController for real-time safe duplicate checking
  const duplicateCheckTimer = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);

  // Form State - Defaulting to Saudi Arabia initially
  const [form, setForm] = useState({
    fullName: '', 
    idNumber: '', 
    phone: '', 
    country: 'المملكة العربية السعودية', 
    otherCountry: '', 
    city: '', 
    requestType: '', 
    description: '', 
    iban: '', 
    bankName: '', 
    otherBankName: '', 
    maritalStatus: ''
  });

  const activeCountryCode = useMemo(() => resolveCountryCode(form.country), [form.country]);
  const activeCountryInfo = useMemo(() => POPULAR_COUNTRIES[activeCountryCode], [activeCountryCode]);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [successes, setSuccesses] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsBankDropdownOpen(false);
      }
      if (maritalDropdownRef.current && !maritalDropdownRef.current.contains(event.target as Node)) {
        setIsMaritalDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Form Progress Calculator
  const calculateCompleteness = () => {
    const fields = [
      form.fullName, form.idNumber, form.phone,
      form.country, form.city, form.maritalStatus, form.requestType,
      form.description
    ];
    const filledValid = fields.filter((f, idx) => {
      if (!f || f.trim() === '') return false;
      const key = ['fullName', 'idNumber', 'phone', 'country', 'city', 'maritalStatus', 'requestType', 'description'][idx];
      return !errors[key];
    }).length;

    const extraScore = agreed ? 1 : 0;
    const totalFields = fields.length + 1; // +1 for agreement
    return Math.round(((filledValid + extraScore) / totalFields) * 100);
  };

  const completeness = calculateCompleteness();

  // فحص الخلفية الآمن لمنع تكرار الطلبات النشطة (Debounced Check)
  const triggerDuplicateCheck = (updatedForm: typeof form) => {
    if (duplicateCheckTimer.current) {
      clearTimeout(duplicateCheckTimer.current);
    }

    const idRes = validateIdNumber(updatedForm.idNumber, updatedForm.country);
    const phoneRes = validatePhone(updatedForm.phone, updatedForm.country);

    // يلزم توفر معرف صالح واحد على الأقل للبدء بالفحص
    if (!idRes.isValid && !phoneRes.isValid) {
      return;
    }

    duplicateCheckTimer.current = setTimeout(async () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      try {
        setIsCheckingDuplicate(true);
        const res = await fetch('/api/applications/check-duplicate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id_number: idRes.isValid ? updatedForm.idNumber : undefined,
            phone: phoneRes.isValid ? updatedForm.phone : undefined,
            country: updatedForm.country
          }),
          signal: abortControllerRef.current.signal
        });

        const data = await res.json();
        if (data && data.exists) {
          setActiveAppModal({
            isOpen: true,
            message: data.message || 'يوجد لديكم طلب مسجل مسبقًا في النظام، ولا يمكن تقديم طلب جديد في الوقت الحالي. يمكنكم متابعة حالة الطلب من خلال صفحة تتبع الطلب باستخدام الرقم المرجعي.',
            trackingNumber: data.tracking_number
          });
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          // ignore background transient failure
        }
      } finally {
        setIsCheckingDuplicate(false);
      }
    }, 650);
  };

  // التحقق الفوري والشامل لكل حقل حسب قواعد الدولة
  const validateField = (name: string, value: string, currentFormState?: typeof form) => {
    const activeForm = currentFormState || form;
    let err = '';
    let succ = '';

    if (name === 'fullName') {
      const res = validateFullName(value);
      if (!res.isValid) err = res.error || '';
      else succ = res.successMessage || 'الاسم الثلاثي صالح ومطابق للشروط';
    } else if (name === 'idNumber') {
      const res = validateIdNumber(value, activeForm.country);
      if (!res.isValid) err = res.error || '';
      else succ = res.successMessage || 'رقم الهوية الوطنية / الجواز صالح';
    } else if (name === 'phone') {
      const res = validatePhone(value, activeForm.country);
      if (!res.isValid) err = res.error || '';
      else succ = res.successMessage || 'رقم الهاتف صالح للدولة المحددة';
    } else if (name === 'maritalStatus') {
      const res = validateMaritalStatus(value);
      if (!res.isValid) err = res.error || '';
      else succ = res.successMessage || 'تم تحديد الحالة الاجتماعية';
    } else if (name === 'country') {
      const res = validateCountry(value, activeForm.otherCountry);
      if (!res.isValid) err = res.error || '';
      else succ = res.successMessage || 'تم اختيار الدولة';
    } else if (name === 'city') {
      const res = validateCity(value);
      if (!res.isValid) err = res.error || '';
      else succ = res.successMessage || 'العنوان / المدينة مكتمل';
    } else if (name === 'requestType') {
      const res = validateRequestType(value);
      if (!res.isValid) err = res.error || '';
      else succ = res.successMessage || 'تم اختيار البرنامج';
    } else if (name === 'bankName') {
      const res = validateBankName(value, activeForm.otherBankName);
      if (!res.isValid) err = res.error || '';
      else if (value.trim()) succ = res.successMessage || 'اسم البنك معتمد';
    } else if (name === 'iban') {
      const res = validateIban(value);
      if (!res.isValid) err = res.error || '';
      else if (value.trim()) succ = res.successMessage || 'رقم الآيبان البنكي مكتمل وصحيح';
    } else if (name === 'description') {
      const res = validateDescription(value);
      if (!res.isValid) err = res.error || '';
      else succ = res.successMessage || 'تم توثيق شرح وتفاصيل الحالة';
    }

    setErrors(prev => ({ ...prev, [name]: err }));
    setSuccesses(prev => ({ ...prev, [name]: succ }));
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setTouched(prev => ({ ...prev, [name]: true }));
    validateField(name, value);
    if (['idNumber', 'phone'].includes(name)) {
      triggerDuplicateCheck({ ...form, [name]: value });
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    const updated = { ...form, [name]: value };
    setForm(updated);
    setTouched(prev => ({ ...prev, [name]: true }));
    validateField(name, value, updated);
    if (['idNumber', 'phone'].includes(name)) {
      triggerDuplicateCheck(updated);
    }
  };

  const selectValue = (name: string, value: string) => {
    const updated = { ...form, [name]: value };
    setForm(updated);
    setTouched(prev => ({ ...prev, [name]: true }));
    validateField(name, value, updated);
    if (['idNumber', 'phone'].includes(name)) {
      triggerDuplicateCheck(updated);
    }
  };

  // تغيير الجنسية وإعادة تقييم قواعد الهوية ورقم الهاتف تلقائياً
  const handleNationalityChange = (selectedCountry: GlobalCountry) => {
    const updated = { ...form, country: selectedCountry.nameAr };
    setForm(updated);
    setTouched(prev => ({ ...prev, country: true }));
    validateField('country', selectedCountry.nameAr, updated);
    
    // إعادة تقييم فوري لرقم الهوية إن كان مدخلاً
    if (form.idNumber) {
      validateField('idNumber', form.idNumber, updated);
    }
    // إعادة تقييم فوري لرقم الهاتف إن كان مدخلاً
    if (form.phone) {
      validateField('phone', form.phone, updated);
    }

    triggerDuplicateCheck(updated);
  };

  const handleCountryChange = (newCountryName: string, newCountryCode?: CountryCode) => {
    const matched = getAllCountries().find(c => c.nameAr === newCountryName || (newCountryCode && c.code === newCountryCode));
    if (matched) {
      handleNationalityChange(matched);
      return;
    }
    const updated = { ...form, country: newCountryName };
    setForm(updated);
    setTouched(prev => ({ ...prev, country: true }));
    validateField('country', newCountryName, updated);
    
    if (form.idNumber) {
      validateField('idNumber', form.idNumber, updated);
    }
    if (form.phone) {
      validateField('phone', form.phone, updated);
    }

    triggerDuplicateCheck(updated);
  };

  const validateStep = (currentStep: number): boolean => {
    const errs: Record<string, string> = {};
    const touchedFields: Record<string, boolean> = {};

    if (currentStep === 1) {
      const countryRes = validateCountry(form.country, form.otherCountry);
      if (!countryRes.isValid) errs.country = countryRes.error || 'الدولة مطلوبة';
      touchedFields.country = true;

      const nameRes = validateFullName(form.fullName);
      if (!nameRes.isValid) errs.fullName = nameRes.error || 'الاسم الكامل مطلوب';
      touchedFields.fullName = true;

      const idRes = validateIdNumber(form.idNumber, form.country);
      if (!idRes.isValid) errs.idNumber = idRes.error || 'رقم الهوية مطلوب';
      touchedFields.idNumber = true;

      const phoneRes = validatePhone(form.phone, form.country);
      if (!phoneRes.isValid) errs.phone = phoneRes.error || 'رقم الهاتف مطلوب';
      touchedFields.phone = true;

      const maritalRes = validateMaritalStatus(form.maritalStatus);
      if (!maritalRes.isValid) errs.maritalStatus = maritalRes.error || 'الحالة الاجتماعية مطلوبة';
      touchedFields.maritalStatus = true;
    } else if (currentStep === 2) {
      const cityRes = validateCity(form.city);
      if (!cityRes.isValid) errs.city = cityRes.error || 'المدينة مطلوبة';
      touchedFields.city = true;

      const reqTypeRes = validateRequestType(form.requestType);
      if (!reqTypeRes.isValid) errs.requestType = reqTypeRes.error || 'نوع البرنامج مطلوب';
      touchedFields.requestType = true;

      if (form.bankName.trim()) {
        const bankRes = validateBankName(form.bankName, form.otherBankName);
        if (!bankRes.isValid) errs.bankName = bankRes.error || 'يرجى كتابة اسم البنك';
        touchedFields.bankName = true;
      } else {
        errs.bankName = '';
      }

      if (form.iban.trim()) {
        const ibanRes = validateIban(form.iban);
        if (!ibanRes.isValid) errs.iban = ibanRes.error || 'صيغة رقم الآيبان غير صحيحة';
        touchedFields.iban = true;
      } else {
        errs.iban = '';
      }

      const descRes = validateDescription(form.description);
      if (!descRes.isValid) errs.description = descRes.error || 'وصف الحالة مطلوب';
      touchedFields.description = true;
    }
    
    setErrors(prev => ({ ...prev, ...errs }));
    setTouched(prev => ({ ...prev, ...touchedFields }));

    return Object.values(errs).every(v => !v);
  };

  const formatIban = (val: string) => {
    const clean = val.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const parts = [];
    for (let i = 0; i < clean.length; i += 4) {
      parts.push(clean.substring(i, i + 4));
    }
    return parts.join(' ');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!validateStep(1)) {
      toast.error('يرجى مراجعة البيانات الشخصية والتأكد من صحتها.');
      return;
    }
    if (!validateStep(2)) {
      toast.error('يرجى مراجعة تفاصيل البرنامج والحساب البنكي.');
      return;
    }
    if (!agreed) {
      setErrors(prev => ({ ...prev, agreed: 'يجب الإقرار بصحة البيانات والموافقة على الشروط والأحكام' }));
      toast.error('يرجى الموافقة على الشروط والأحكام لتقديم الطلب.');
      return;
    }

    const { isValid, errors: validationErrors } = validateFullApplication({ ...form, agreed });
    if (!isValid) {
      setErrors(validationErrors);
      toast.error('يرجى التأكد من استيفاء كافة الحقول للشروط المطلوبة.');
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitError('');

      // إرسال الطلب إلى الـ Backend الآمن للتحقق Server-Side وفحص منع التكرار
      const res = await fetch('/api/applications/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ...form,
          agreed
        })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        if (data.tracking_number) {
          setServerTrackingNum(data.tracking_number);
        }
        setSubmitted(true);
        toast.success('تم استلام طلبك واعتماده بنجاح وبسرية تامة!');
      } else if (res.status === 409 || data.code === 'ACTIVE_APPLICATION_EXISTS') {
        // تنبيه وجود طلب نشط مسجل مسبقاً
        setActiveAppModal({
          isOpen: true,
          message: data.message || 'يوجد لديكم طلب مسجل مسبقًا في النظام، ولا يمكن تقديم طلب جديد في الوقت الحالي. يمكنكم متابعة حالة الطلب من خلال صفحة تتبع الطلب باستخدام الرقم المرجعي.',
          trackingNumber: data.existingTrackingNumber,
          status: data.existingStatus,
          createdAt: data.existingCreatedAt
        });
        setSubmitError(data.message);
        toast.error('يوجد لديكم طلب نشط مسجل مسبقاً في النظام.');
      } else if (data.errors) {
        setErrors(data.errors);
        setSubmitError(data.message || 'يرجى مراجعة وتصحيح البيانات غير المستوفية للشروط.');
        toast.error('البيانات المدخلة غير مستوفية للشروط.');
      } else {
        throw new Error(data.message || 'تعذر إرسال الطلب، يرجى المحاولة مرة أخرى.');
      }
    } catch (err: any) {
      console.error('Submission Error:', err);
      setSubmitError(err.message || 'حدث خطأ أثناء معالجة الطلب في الخادم. يرجى إعادة المحاولة.');
      toast.error(err.message || 'حدث خطأ أثناء إرسال الطلب.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(displayTrackingNum);
    setCopied(true);
    toast.success('تم نسخ رقم التتبع للحافظة');
    setTimeout(() => setCopied(false), 2000);
  };

  const assistancePrograms = [
    {
      id: 'housing',
      title: 'برنامج الإسكان والترميم',
      dbValue: 'برنامج الإسكان',
      description: 'دعم تملك المنازل الملائمة، وترميم البيوت الآيلة للسقوط للأسر الأشد حاجة لضمان حياة كريمة ومستقرة.',
      icon: Home,
      badge: 'الاستقرار السكني'
    },
    {
      id: 'financial',
      title: 'برنامج الدعم المالي المباشر',
      dbValue: 'برنامج الدعم المالي',
      description: 'مساعدات نقدية عاجلة مخصصة لسداد الاحتياجات المعيشية الأساسية، الفواتير، والأعباء المالية الطارئة.',
      icon: Coins,
      badge: 'التمكين الاقتصادي'
    },
    {
      id: 'transport',
      title: 'برنامج دعم وسائل النقل والمواصلات',
      dbValue: 'برنامج دعم وسائل النقل',
      description: 'منح مركبات حديثة مجهزة ومخصصة لمساندة الأفراد والعائلات على التوجه للعمل، الدراسة والخدمات الأساسية.',
      icon: Car,
      badge: 'تسهيل التنقل'
    },
    {
      id: 'investment',
      title: 'برنامج تمويل المشاريع المتناهية الصغر',
      dbValue: 'برنامج تمويل المشاريع ودعم الاستثمارات',
      description: 'تقديم رأس مال تشغيلي مع تدريب وإشراف مهني متكامل لتمكين الأسر المنتجة وتحويلها للاعتماد الذاتي المستدام.',
      icon: Briefcase,
      badge: 'ريادة ومشاريع'
    }
  ];

  const labelClass = "block text-xs sm:text-sm font-bold text-[var(--primary)] mb-1.5 sm:mb-2 px-0.5";
  
  const getContainerStyle = (fieldName: string) => {
    if (errors[fieldName]) {
      return "relative rounded-xl sm:rounded-2xl border bg-rose-50/15 border-rose-400 ring-2 ring-rose-100 transition-all duration-300";
    }
    if (touched[fieldName] && successes[fieldName] && form[fieldName as keyof typeof form]) {
      return "relative rounded-xl sm:rounded-2xl border bg-emerald-50/10 border-emerald-500/50 ring-1 ring-emerald-500/20 transition-all duration-300";
    }
    return "relative rounded-xl sm:rounded-2xl border bg-white border-[var(--primary)]/15 hover:border-[var(--primary)]/35 transition-all duration-300 focus-within:ring-2 focus-within:ring-[var(--gold)]/20 focus-within:border-[var(--gold)]";
  };

  if (submitted) {
    return (
      <div className="bg-[var(--background)] min-h-screen pb-24">
        <SEO title="تم تقديم طلب المساعدة بنجاح" description="تم استلام طلب المساعدة بنجاح وسنقوم بمراجعته قريباً." type="WebPage" />
        
        <div className="page-header text-center">
          <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6">
            <h1 className="text-white font-black mb-3" style={{ fontSize: 'clamp(1.8rem, 4.5vw, 3rem)', fontFamily: 'var(--font-heading)', color: '#ffffff' }}>أمان وتنمية مستدامة</h1>
          </div>
        </div>

        <div className="max-w-3xl mx-auto px-4 -mt-14 relative z-20">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 100, damping: 20 }}
            className="bg-white rounded-2xl sm:rounded-[2.5rem] p-6 sm:p-10 md:p-12 shadow-[0_25px_60px_-15px_rgba(var(--primary-rgb),0.08)] border border-[var(--primary)]/5 text-center relative overflow-hidden"
          >
            <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-r from-[var(--primary)] via-[var(--gold)] to-[var(--primary)]"></div>
            
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-tr from-[var(--primary)] to-[var(--primary)] flex items-center justify-center mx-auto mb-6 sm:mb-8 shadow-xl relative">
              <CheckCircle size={40} className="text-[var(--gold)] sm:w-12 sm:h-12" strokeWidth={2.5} />
              <motion.div 
                animate={{ scale: [1, 1.2, 1] }} 
                transition={{ repeat: Infinity, duration: 2.5 }}
                className="absolute inset-0 rounded-full border border-[var(--gold)]/20"
              />
            </div>

            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold bg-[var(--primary)]/5 text-[var(--primary)] mb-3 sm:mb-4">
              <Sparkles size={12} className="text-[var(--gold)]" /> تم تسجيل الطلب رسمياً في الخوادم
            </span>

            <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-[var(--primary)] mb-4" style={{ fontFamily: 'var(--font-heading)' }}>
              تم استلام طلبك بنجاح وبسرية تامة!
            </h2>
            
            <p className="text-[var(--primary)]/75 text-sm sm:text-base md:text-lg max-w-xl mx-auto mb-8 sm:mb-10 leading-relaxed" style={{ fontFamily: 'var(--font-body)' }}>
              أخي الكريم / أختي الكريمة،<br />
              نشكركم على ثقتكم بمؤسسة الوليد للإنسانية. نفيدكم بأنه تم استلام طلبكم وإحالته إلى الجهة المختصة لدراسة الحالة وإجراء التحقق من البيانات وذلك وفق الإجراءات والمعايير المعتمدة لدى المؤسسة وسيتم التواصل معكم عند استكمال إجراءات المراجعة أو عند الحاجة إلى أي معلومات إضافية. مع خالص التقدير لتعاونكم وثقتكم.
            </p>

            <div className="bg-[var(--background)] rounded-2xl sm:rounded-3xl p-5 sm:p-8 mb-8 sm:mb-10 border border-[var(--primary)]/10 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-1.5 h-full bg-[var(--gold)]"></div>
              
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="text-right">
                  <span className="text-xs font-bold text-[var(--primary)]/50 block mb-1">رقم تتبع المعاملة الموحد</span>
                  <span className="text-2xl sm:text-3xl font-black text-[var(--primary)] tracking-wider block font-mono break-all">{displayTrackingNum}</span>
                </div>
                
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <button 
                    onClick={handleCopy} 
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 sm:py-3 bg-white hover:bg-slate-50 border border-[var(--primary)]/10 text-xs font-bold rounded-xl text-[var(--primary)] transition-all hover:shadow-sm"
                  >
                    {copied ? <Check size={15} className="text-[var(--success)]" /> : <Copy size={15} className="text-[var(--gold)]" />}
                    {copied ? 'تم النسخ!' : 'نسخ الرقم'}
                  </button>
                  <button 
                    onClick={() => window.print()} 
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 sm:py-3 bg-white hover:bg-slate-50 border border-[var(--primary)]/10 text-xs font-bold rounded-xl text-[var(--primary)] transition-all hover:shadow-sm"
                  >
                    <FileText size={15} className="text-[var(--gold)]" />
                    طباعة الإيصال
                  </button>
                </div>
              </div>
              
              <div className="mt-4 pt-4 border-t border-[var(--primary)]/5 flex flex-wrap gap-y-2 justify-between text-[11px] sm:text-xs text-[var(--primary)]/60 font-medium">
                <span>تاريخ التقديم: {new Date().toLocaleDateString('ar-SA')}</span>
                <span>حالة المعاملة: <strong className="text-[var(--warning)]">تحت الدراسة المبدئية</strong></span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
              <Link 
                href={`/track?id=${encodeURIComponent(displayTrackingNum)}`}
                className="btn-royal py-3.5 sm:py-4 px-6 sm:px-8 rounded-xl sm:rounded-2xl text-sm sm:text-base font-bold flex items-center justify-center gap-2 shadow-lg shadow-[var(--primary)]/10" 
              >
                تتبع المعاملة الآن
              </Link>
              <Link 
                className="btn-secondary py-3.5 sm:py-4 px-6 sm:px-8 rounded-xl sm:rounded-2xl text-sm sm:text-base font-semibold text-[var(--primary)] border-2 border-[var(--primary)]/20 hover:border-[var(--primary)] hover:bg-[var(--primary)]/5 flex items-center justify-center gap-2" 
                href="/"
              >
                العودة للرئيسية
              </Link>
            </div>

            {/* WhatsApp Expedited Follow-up */}
            <WhatsAppSupport trackingNumber={displayTrackingNum} variant="success" />
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--background)] min-h-screen pb-24">
      <SEO title="تقديم طلب مساعدة إنسانية" description="بوابة تقديم طلبات المساعدة لمؤسسة الوليد للإنسانية - إسكان، سيارات، ودعم مالي مباشر." type="WebPage" />
      
      {/* Active Application Duplicate Modal */}
      {activeAppModal && activeAppModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-[var(--primary)]/10 text-center relative overflow-hidden"
          >
            <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-r from-amber-500 via-[var(--gold)] to-amber-500" />
            
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto mb-5 text-amber-600 shadow-sm">
              <AlertCircle size={36} />
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100/70 text-amber-800 mb-3">
              تنبيه: طلب نشط قيد المعالجة
            </span>

            <h3 className="text-xl sm:text-2xl font-black text-[var(--primary)] mb-3" style={{ fontFamily: 'var(--font-heading)' }}>
              طلب قائم ومسجل مسبقاً
            </h3>

            <p className="text-[var(--primary)]/80 text-xs sm:text-sm md:text-base leading-relaxed mb-6 bg-slate-50 p-4 rounded-xl border border-slate-100 text-right font-medium" style={{ fontFamily: 'var(--font-body)' }}>
              {activeAppModal.message}
            </p>

            {activeAppModal.trackingNumber && (
              <div className="bg-[var(--background)] p-4 rounded-xl border border-[var(--primary)]/10 mb-6 text-right">
                <span className="text-[11px] font-bold text-[var(--primary)]/60 block mb-1">الرقم المرجعي للطلب القائم:</span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm sm:text-base font-black text-[var(--primary)] font-mono">{activeAppModal.trackingNumber}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(activeAppModal.trackingNumber || '');
                      toast.success('تم نسخ الرقم المرجعي للحافظة');
                    }}
                    className="text-xs font-bold text-[var(--gold-dark)] bg-white px-2.5 py-1.5 rounded-lg border border-[var(--primary)]/10 hover:bg-slate-50 flex items-center gap-1 transition-colors"
                  >
                    <Copy size={13} /> نسخ
                  </button>
                </div>
                {activeAppModal.status && (
                  <div className="mt-2 pt-2 border-t border-[var(--primary)]/5 flex justify-between text-xs text-[var(--primary)]/70 font-semibold">
                    <span>حالة الطلب المسجلة:</span>
                    <span className="text-amber-700 font-bold">{activeAppModal.status}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              {activeAppModal.trackingNumber && (
                <Link
                  href={`/track?id=${encodeURIComponent(activeAppModal.trackingNumber)}`}
                  className="btn-royal flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5"
                >
                  متابعة حالة الطلب الآن
                </Link>
              )}
              <button
                type="button"
                onClick={() => setActiveAppModal(null)}
                className="btn-secondary flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold text-[var(--primary)] border border-slate-300 hover:bg-slate-50 flex items-center justify-center gap-1.5"
              >
                إغلاق والعودة
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Luxury Page Header */}
      <div className="page-header text-center">
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 md:px-12">
          <div className="flex items-center justify-center gap-2 text-xs font-semibold mb-3 sm:mb-4 text-white/70">
            <Link href="/" className="hover:text-white transition-colors">الرئيسية</Link>
            <span>/</span>
            <span className="text-white">بوابة المساعدات</span>
            <span>/</span>
            <span className="text-[var(--gold)]">تقديم طلب جديد</span>
          </div>
          <h1 className="text-white font-black mb-3 sm:mb-4" style={{ fontSize: 'clamp(2rem, 5vw, 3.4rem)', fontFamily: 'var(--font-heading)', letterSpacing: '-0.02em', color: '#ffffff' }}>
            بوابة المساعدات الإنسانية
          </h1>
          <div className="w-16 h-1 bg-gradient-to-r from-[var(--gold)] to-[var(--gold-light)] mx-auto rounded-full mb-3 sm:mb-4" />
          <p className="text-white/85 text-sm sm:text-base md:text-lg max-w-2xl mx-auto leading-relaxed" style={{ fontFamily: 'var(--font-body)' }}>
            بوابة إلكترونية آمنة لخدمتكم وتمكينكم. نسعى في مؤسسة الوليد للإنسانية إلى تسريع دراسة طلباتكم بموثوقية وسرية تامة.
          </p>
        </div>
      </div>

      <div className="max-w-4xl lg:max-w-5xl w-full mx-auto px-3.5 sm:px-6 md:px-8 -mt-12 relative z-30">
        
        {/* Dynamic Completeness Meter & Visual Steps Map */}
        <div className="bg-white rounded-2xl sm:rounded-[2rem] shadow-[0_20px_50px_-15px_rgba(var(--primary-rgb),0.04)] border border-[var(--primary)]/5 p-4 sm:p-6 md:p-8 mb-6 sm:mb-8">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div className="text-right">
              <h3 className="text-[var(--primary)] font-black text-base sm:text-lg md:text-xl mb-0.5 sm:mb-1">مؤشر جاهزية واستكمال الطلب</h3>
              <p className="text-[11px] sm:text-xs text-[var(--primary)]/60 font-medium">كلما كانت البيانات مكتملة وأدق، زادت سرعة دراسة طلبك واعتماده.</p>
            </div>
            
            <div className="flex items-center gap-3 sm:gap-4 w-full sm:w-60 shrink-0">
              <div className="w-full bg-[var(--primary)]/5 rounded-full h-2.5 sm:h-3 overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${completeness}%` }}
                  transition={{ duration: 0.5 }}
                  className="h-full bg-gradient-to-r from-[var(--primary)] to-[var(--gold)] rounded-full"
                />
              </div>
              <span className="text-xs sm:text-sm font-black text-[var(--primary)] font-mono whitespace-nowrap">{completeness}%</span>
            </div>
          </div>

        </div>

        <div className="bg-white rounded-2xl sm:rounded-[2.2rem] shadow-[0_30px_70px_-15px_rgba(var(--primary-rgb),0.06)] border border-[var(--primary)]/5 p-4 sm:p-7 md:p-10">
          
          <form onSubmit={handleSubmit} className="text-slate-800 space-y-8 sm:space-y-10">
            
              {/* STEP 1: Personal Identification */}
                <div className="space-y-6 sm:space-y-8">
                  <div className="text-right pb-4 border-b border-[var(--primary)]/5 flex items-center justify-between">
                    <div className="flex items-center gap-3 sm:gap-4">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-[var(--primary)]/5 flex items-center justify-center text-[var(--gold)] shrink-0">
                        <User size={22} />
                      </div>
                      <div>
                        <h2 className="text-lg sm:text-xl md:text-2xl font-black text-[var(--primary)]">البيانات الشخصية والتحقق</h2>
                        <p className="text-[11px] sm:text-xs text-[var(--primary)]/60 mt-0.5">يرجى تحديد الدولة وتعبئة الحقول بدقة لتطبيق قواعد التحقق المعتمدة.</p>
                      </div>
                    </div>

                    {isCheckingDuplicate && (
                      <div className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--gold-dark)] bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200">
                        <RefreshCw size={13} className="animate-spin" />
                        <span>جاري التحقق الفوري...</span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                    
                    {/* Row 1, Col 1: Full Name */}
                    <div>
                      <label className={labelClass}>الاسم الكامل <span className="text-rose-500">*</span></label>
                      <div className={getContainerStyle('fullName')}>
                        <div className="absolute right-3.5 sm:right-4 top-1/2 -translate-y-1/2 text-[var(--primary)]/40 pointer-events-none">
                          <User size={18} />
                        </div>
                        <input 
                          id="apply-full-name"
                          className="w-full h-12 sm:h-14 pr-11 sm:pr-12 pl-10 sm:pl-12 bg-transparent outline-none text-xs sm:text-sm font-semibold text-[var(--primary)] placeholder:text-slate-400" 
                          name="fullName" 
                          value={form.fullName} 
                          onChange={handleChange} 
                          onBlur={handleBlur} 
                          placeholder="أدخل الأسم الكامل"
                        />
                        {errors.fullName ? (
                          <div className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-rose-500 pointer-events-none">
                            <AlertCircle size={17} />
                          </div>
                        ) : touched.fullName && successes.fullName && form.fullName ? (
                          <div className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-emerald-600 pointer-events-none">
                            <Check size={17} strokeWidth={3} />
                          </div>
                        ) : null}
                      </div>
                      {errors.fullName ? (
                        <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                          <AlertCircle size={13} className="shrink-0 text-rose-500" /> {errors.fullName}
                        </p>
                      ) : touched.fullName && successes.fullName && form.fullName ? (
                        <p className="text-emerald-700 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                          <Check size={13} className="shrink-0 text-emerald-600" strokeWidth={3} /> {successes.fullName}
                        </p>
                      ) : null}
                    </div>

                    {/* Row 1, Col 2: Nationality Combobox (Global & Searchable) */}
                    <div>
                      <label className={labelClass}>الجنسية <span className="text-rose-500">*</span></label>
                      <NationalitySelect
                        id="apply-nationality"
                        value={form.country}
                        onChange={handleNationalityChange}
                        onBlur={() => {
                          setTouched(prev => ({ ...prev, country: true }));
                          validateField('country', form.country);
                          triggerDuplicateCheck(form);
                        }}
                        error={errors.country}
                        success={successes.country}
                        touched={touched.country}
                      />
                      {errors.country ? (
                        <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                          <AlertCircle size={13} className="shrink-0 text-rose-500" /> {errors.country}
                        </p>
                      ) : touched.country && successes.country && form.country ? (
                        <p className="text-emerald-700 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                          <Check size={13} className="shrink-0 text-emerald-600" strokeWidth={3} /> {successes.country}
                        </p>
                      ) : null}
                    </div>

                    {/* Row 2, Col 1: ID / Passport number (Country-Aware Dynamic) */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5 sm:mb-2 px-0.5">
                        <label className="block text-xs sm:text-sm font-bold text-[var(--primary)]">
                          رقم الهوية الوطنية <span className="text-rose-500">*</span>
                        </label>
                      </div>
                      <div className={getContainerStyle('idNumber')}>
                        <div className="absolute right-3.5 sm:right-4 top-1/2 -translate-y-1/2 text-[var(--primary)]/40 pointer-events-none">
                          <ShieldCheck size={18} />
                        </div>
                        <input 
                          id="apply-id-number"
                          className="w-full h-12 sm:h-14 pr-11 sm:pr-12 pl-10 sm:pl-12 bg-transparent outline-none text-xs sm:text-sm font-semibold text-[var(--primary)] placeholder:text-slate-400 font-mono uppercase" 
                          name="idNumber" 
                          value={form.idNumber} 
                          onChange={handleChange} 
                          onBlur={handleBlur} 
                          placeholder={activeCountryInfo ? ` ${activeCountryInfo.idExample}` : "أدخل رقم الهوية أو الجواز"}
                          maxLength={30}
                        />
                        {errors.idNumber ? (
                          <div className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-rose-500 pointer-events-none">
                            <AlertCircle size={17} />
                          </div>
                        ) : touched.idNumber && successes.idNumber && form.idNumber ? (
                          <div className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-emerald-600 pointer-events-none">
                            <Check size={17} strokeWidth={3} />
                          </div>
                        ) : (
                          <div className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none">
                            <Lock size={15} />
                          </div>
                        )}
                      </div>
                      {errors.idNumber ? (
                        <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                          <AlertCircle size={13} className="shrink-0 text-rose-500" /> {errors.idNumber}
                        </p>
                      ) : touched.idNumber && successes.idNumber && form.idNumber ? (
                        <p className="text-emerald-700 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                          <Check size={13} className="shrink-0 text-emerald-600" strokeWidth={3} /> {successes.idNumber}
                        </p>
                      ) : null}
                    </div>

                    {/* Row 2, Col 2: Phone number (libphonenumber-js + E.164 + Country Sync) */}
                    <div>
                      <label className={labelClass}>رقم الهاتف <span className="text-rose-500">*</span></label>
                      <div className={`${getContainerStyle('phone')} p-0`}>
                        <PhoneInput 
                          name="phone"
                          value={form.phone} 
                          countryCode={activeCountryCode}
                          onCountryChange={(code, nameAr) => {
                            const matched = getAllCountries().find(c => c.code === code);
                            if (matched) {
                              handleNationalityChange(matched);
                            } else {
                              handleCountryChange(nameAr, code);
                            }
                          }}
                          onChange={(val) => {
                            const updated = { ...form, phone: val };
                            setForm(updated);
                            setTouched(prev => ({ ...prev, phone: true }));
                            validateField('phone', val, updated);
                            triggerDuplicateCheck(updated);
                          }}
                          onBlur={() => {
                            setTouched(prev => ({ ...prev, phone: true }));
                            validateField('phone', form.phone);
                            triggerDuplicateCheck(form);
                          }}
                        />
                      </div>
                      {errors.phone ? (
                        <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                          <AlertCircle size={13} className="shrink-0 text-rose-500" /> {errors.phone}
                        </p>
                      ) : touched.phone && successes.phone && form.phone ? (
                        <p className="text-emerald-700 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                          <Check size={13} className="shrink-0 text-emerald-600" strokeWidth={3} /> {successes.phone}
                        </p>
                      ) : null}
                    </div>

                    {/* Row 3, Col 1: Marital status custom dropdown */}
                    <div>
                      <label className={labelClass}>الحالة الاجتماعية <span className="text-rose-500">*</span></label>
                      <div className="relative" ref={maritalDropdownRef}>
                        <div className="absolute right-3.5 sm:right-4 top-1/2 -translate-y-1/2 text-[var(--primary)]/40 pointer-events-none z-10">
                          <Heart size={18} />
                        </div>
                        <button
                          id="apply-marital-status"
                          type="button"
                          onClick={() => setIsMaritalDropdownOpen(!isMaritalDropdownOpen)}
                          className={`w-full h-12 sm:h-14 pr-11 sm:pr-12 pl-4 sm:pl-5 bg-white border rounded-xl sm:rounded-2xl text-right flex items-center justify-between font-semibold text-xs sm:text-sm text-[var(--primary)] transition-all duration-300 ${
                            errors.maritalStatus 
                              ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/15' 
                              : form.maritalStatus 
                                ? 'border-emerald-500/50 ring-1 ring-emerald-500/20 bg-emerald-50/10'
                                : 'border-[var(--primary)]/15 hover:border-[var(--primary)]/35'
                          }`}
                        >
                          <span className={form.maritalStatus ? 'text-[var(--primary)] font-bold' : 'text-slate-400'}>
                            {form.maritalStatus || 'اختر الحالة الاجتماعية'}
                          </span>
                          <ChevronDown size={17} className={`text-[var(--primary)]/40 shrink-0 transition-transform duration-300 ${isMaritalDropdownOpen ? 'rotate-180 text-[var(--primary)]' : ''}`} />
                        </button>
                        
                        <AnimatePresence>
                          {isMaritalDropdownOpen && (
                            <motion.div 
                              initial={{ opacity: 0, y: 8, scale: 0.98 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 8, scale: 0.98 }}
                              className="absolute top-full mt-1.5 w-full bg-white border border-[var(--primary)]/10 rounded-xl sm:rounded-2xl shadow-xl z-50 overflow-hidden"
                            >
                              {['أعزب', 'متزوج', 'مطلق', 'أرمل'].map((status) => (
                                <button
                                  key={status}
                                  type="button"
                                  onClick={() => {
                                    selectValue('maritalStatus', status);
                                    setIsMaritalDropdownOpen(false);
                                  }}
                                  className="w-full text-right px-4 sm:px-5 py-3 hover:bg-[var(--background)] text-xs sm:text-sm font-semibold text-[var(--primary)] border-b border-[var(--primary)]/5 last:border-0 transition-colors flex items-center justify-between"
                                >
                                  <span>{status}</span>
                                  {form.maritalStatus === status && <Check size={15} className="text-[var(--gold)]" />}
                                </button>
                              ))}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                      {errors.maritalStatus ? (
                        <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                          <AlertCircle size={13} className="shrink-0 text-rose-500" /> {errors.maritalStatus}
                        </p>
                      ) : touched.maritalStatus && successes.maritalStatus && form.maritalStatus ? (
                        <p className="text-emerald-700 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                          <Check size={13} className="shrink-0 text-emerald-600" strokeWidth={3} /> {successes.maritalStatus}
                        </p>
                      ) : null}
                    </div>

                  </div>
                </div>

              {/* STEP 2: Request Details & Banking Info */}
                <div className="space-y-8 sm:space-y-10">
                  <div className="text-right pb-4 border-b border-[var(--primary)]/5 flex items-center gap-3 sm:gap-4">
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-[var(--primary)]/5 flex items-center justify-center text-[var(--gold)] shrink-0">
                      <Sparkles size={22} />
                    </div>
                    <div>
                      <h2 className="text-lg sm:text-xl md:text-2xl font-black text-[var(--primary)]">تفاصيل برنامج الدعم والبيانات البنكية</h2>
                      <p className="text-[11px] sm:text-xs text-[var(--primary)]/60 mt-0.5">يرجى تحديد البرنامج المناسب، ويمكنك إدخال بيانات الحساب البنكي اختيارياً لتحويل الدعم عند الاعتماد.</p>
                    </div>
                  </div>

                  {/* Program Selection */}
                  <div>
                    <label className="block text-xs sm:text-sm font-black text-[var(--primary)] mb-3 sm:mb-4 px-0.5">
                      اختر البرنامج الإنساني المناسب لاحتياجك <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                      {assistancePrograms.map((prog) => {
                        const isSelected = form.requestType === prog.dbValue;
                        const IconComponent = prog.icon;
                        return (
                          <motion.div
                            key={prog.id}
                            whileHover={{ y: -2 }}
                            onClick={() => selectValue('requestType', prog.dbValue)}
                            className={`p-4 sm:p-5 rounded-xl sm:rounded-2xl border-2 text-right cursor-pointer transition-all duration-300 relative overflow-hidden flex flex-col justify-between min-h-[140px] sm:min-h-[160px] ${
                              isSelected 
                                ? 'border-[var(--gold)] bg-[var(--primary)]/5 shadow-md shadow-[var(--gold)]/5' 
                                : 'border-[var(--primary)]/15 bg-white hover:border-[var(--primary)]/35'
                            }`}
                          >
                            <div>
                              <div className="flex justify-between items-start mb-2.5 sm:mb-3 gap-2">
                                <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${isSelected ? 'bg-[var(--primary)] text-[var(--gold)]' : 'bg-[var(--primary)]/5 text-[var(--primary)]'}`}>
                                  <IconComponent size={19} />
                                </div>
                                <span className={`text-[9px] sm:text-[10px] font-bold px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full whitespace-nowrap ${isSelected ? 'bg-[var(--gold)]/20 text-[var(--gold-dark)]' : 'bg-slate-100 text-slate-600'}`}>
                                  {prog.badge}
                                </span>
                              </div>
                              <h3 className="font-bold text-[var(--primary)] text-xs sm:text-sm mb-1">{prog.title}</h3>
                              <p className="text-[11px] sm:text-xs text-[var(--primary)]/70 leading-relaxed line-clamp-2">{prog.description}</p>
                            </div>
                            
                            {isSelected && (
                              <div className="absolute top-2 left-2 w-5 h-5 bg-[var(--gold)] rounded-full flex items-center justify-center shadow-sm">
                                <Check size={12} className="text-white" strokeWidth={3} />
                              </div>
                            )}
                          </motion.div>
                        );
                      })}
                    </div>
                    {errors.requestType ? (
                      <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-2 flex items-center gap-1">
                        <AlertCircle size={13} className="shrink-0 text-rose-500" /> {errors.requestType}
                      </p>
                    ) : null}
                  </div>

                  {/* City / Residence Address */}
                  <div>
                    <label className={labelClass}>مكان الإقامة / المدينة أو المحافظة <span className="text-rose-500">*</span></label>
                    <div className={getContainerStyle('city')}>
                      <div className="absolute right-3.5 sm:right-4 top-1/2 -translate-y-1/2 text-[var(--primary)]/40 pointer-events-none">
                        <MapPin size={18} />
                      </div>
                      <input 
                        id="apply-city"
                        className="w-full h-12 sm:h-14 pr-11 sm:pr-12 pl-10 sm:pl-12 bg-transparent outline-none text-xs sm:text-sm font-semibold text-[var(--primary)] placeholder:text-slate-400" 
                        name="city" 
                        value={form.city} 
                        onChange={handleChange} 
                        onBlur={handleBlur} 
                        placeholder="أدخل المدينة أو المحافظة وعنوان الإقامة الحالي"
                      />
                      {errors.city ? (
                        <div className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-rose-500 pointer-events-none">
                          <AlertCircle size={17} />
                        </div>
                      ) : touched.city && successes.city && form.city ? (
                        <div className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-emerald-600 pointer-events-none">
                          <Check size={17} strokeWidth={3} />
                        </div>
                      ) : null}
                    </div>
                    {errors.city ? (
                      <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                        <AlertCircle size={13} className="shrink-0 text-rose-500" /> {errors.city}
                      </p>
                    ) : touched.city && successes.city && form.city ? (
                      <p className="text-emerald-700 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                        <Check size={13} className="shrink-0 text-emerald-600" strokeWidth={3} /> {successes.city}
                      </p>
                    ) : null}
                  </div>

                  {/* Banking Info Section */}
                  <div className="pt-6 border-t border-[var(--primary)]/5">
                    <h3 className="text-base sm:text-lg font-black text-[var(--primary)] mb-5 sm:mb-6 flex flex-wrap items-center gap-2">
                      <BankIcon size={19} className="text-[var(--gold)]" />
                      <span>بيانات الحساب البنكي المعتمد</span>
                      <span className="text-[11px] sm:text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">اختياري</span>
                    </h3>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
                      
                      {/* Form Inputs (Bank, IBAN) */}
                      <div className="lg:col-span-7 space-y-4 sm:space-y-5">
                        
                        {/* Custom Bank Dropdown */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5 sm:mb-2 px-0.5">
                            <label className="block text-xs sm:text-sm font-bold text-[var(--primary)]">
                              اسم البنك <span className="text-slate-400 font-medium text-[11px]">(اختياري)</span>
                            </label>
                            {form.bankName && (
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = { ...form, bankName: '', otherBankName: '' };
                                  setForm(updated);
                                  setErrors(prev => ({ ...prev, bankName: '' }));
                                  setSuccesses(prev => ({ ...prev, bankName: '' }));
                                }}
                                className="text-[11px] font-bold text-slate-400 hover:text-rose-500 transition-colors"
                              >
                                مسح
                              </button>
                            )}
                          </div>
                          <div className="relative" ref={dropdownRef}>
                            <button
                              type="button"
                              onClick={() => setIsBankDropdownOpen(!isBankDropdownOpen)}
                              className={`w-full h-12 sm:h-14 px-4 sm:px-5 bg-white border rounded-xl sm:rounded-2xl text-right flex items-center justify-between font-semibold text-xs sm:text-sm text-[var(--primary)] transition-all duration-300 ${
                                errors.bankName 
                                  ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/15' 
                                  : form.bankName 
                                    ? 'border-emerald-500/50 ring-1 ring-emerald-500/20 bg-emerald-50/10'
                                    : 'border-[var(--primary)]/15 hover:border-[var(--primary)]/35'
                              }`}
                            >
                              <span className={form.bankName ? 'text-[var(--primary)] font-bold' : 'text-slate-400'}>
                                {form.bankName || 'اختر البنك (اختياري)'}
                              </span>
                              <ChevronDown size={17} className={`text-[var(--primary)]/40 shrink-0 transition-transform duration-300 ${isBankDropdownOpen ? 'rotate-180 text-[var(--primary)]' : ''}`} />
                            </button>
                            
                            <AnimatePresence>
                              {isBankDropdownOpen && (
                                <motion.div 
                                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                                  animate={{ opacity: 1, y: 0, scale: 1 }}
                                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                                  className="absolute top-full mt-1.5 w-full bg-white border border-[var(--primary)]/10 rounded-xl sm:rounded-2xl shadow-xl z-50 overflow-hidden"
                                >
                                  {['مصرف الراجحي', 'البنك الأهلي السعودي', 'بنك الرياض', 'مصرف الإنماء', 'بنك البلاد', 'بنك الإمارات دبي الوطني', 'بنك أبوظبي الأول', 'البنك الأهلي المصري', 'بنك مصر', 'بنك الكويت الوطني', 'بنك قطر الوطني', 'آخر'].map((bank) => (
                                    <button
                                      key={bank}
                                      type="button"
                                      onClick={() => {
                                        selectValue('bankName', bank);
                                        setIsBankDropdownOpen(false);
                                      }}
                                      className="w-full text-right px-4 sm:px-5 py-3 hover:bg-[var(--background)] text-xs sm:text-sm font-semibold text-[var(--primary)] border-b border-[var(--primary)]/5 last:border-0 transition-colors flex items-center justify-between"
                                    >
                                      <span>{bank}</span>
                                      {form.bankName === bank && <Check size={15} className="text-[var(--gold)]" />}
                                    </button>
                                  ))}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                          {errors.bankName ? (
                            <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                              <AlertCircle size={13} className="shrink-0 text-rose-500" /> {errors.bankName}
                            </p>
                          ) : touched.bankName && successes.bankName && form.bankName ? (
                            <p className="text-emerald-700 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                              <Check size={13} className="shrink-0 text-emerald-600" strokeWidth={3} /> {successes.bankName}
                            </p>
                          ) : null}
                        </div>

                        {/* Other Bank input if selected */}
                        {form.bankName === 'آخر' && (
                          <motion.div 
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            className="space-y-1.5"
                          >
                            <label className={labelClass}>يرجى كتابة اسم البنك <span className="text-rose-500">*</span></label>
                            <div className={getContainerStyle('otherBankName')}>
                              <div className="absolute right-3.5 sm:right-4 top-1/2 -translate-y-1/2 text-[var(--primary)]/40 pointer-events-none">
                                <Landmark size={18} />
                              </div>
                              <input 
                                className="w-full h-12 sm:h-14 pr-11 sm:pr-12 pl-4 sm:pl-5 bg-transparent outline-none text-xs sm:text-sm font-semibold text-[var(--primary)] placeholder:text-slate-400" 
                                name="otherBankName" 
                                value={form.otherBankName} 
                                onChange={handleChange} 
                                placeholder="أدخل اسم البنك"
                              />
                            </div>
                          </motion.div>
                        )}

                        {/* IBAN */}
                        <div>
                          <label className={labelClass}>رقم الآيبان البنكي (IBAN) أو رقم الحساب <span className="text-slate-400 font-medium text-[11px]">(اختياري)</span></label>
                          <div className={getContainerStyle('iban')}>
                            <div className="absolute right-3.5 sm:right-4 top-1/2 -translate-y-1/2 text-[var(--primary)]/40 pointer-events-none">
                              <CreditCard size={18} />
                            </div>
                            <input 
                              className="w-full h-12 sm:h-14 pr-11 sm:pr-12 pl-20 sm:pl-24 bg-transparent outline-none text-xs sm:text-sm font-bold text-[var(--primary)] placeholder:text-slate-400 placeholder:font-normal font-mono" 
                              name="iban" 
                              value={form.iban} 
                              onChange={(e) => {
                                const formatted = formatIban(e.target.value);
                                e.target.value = formatted;
                                handleChange(e);
                              }}
                              onBlur={handleBlur} 
                              placeholder="SA00 0000 0000 0000 0000 0000"
                              dir="ltr"
                              style={{ textAlign: 'left' }}
                            />
                            <div className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 text-[10px] sm:text-xs font-black text-[var(--primary)]/35 pointer-events-none">
                              IBAN
                            </div>
                          </div>
                          {errors.iban ? (
                            <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                              <AlertCircle size={13} className="shrink-0 text-rose-500" /> {errors.iban}
                            </p>
                          ) : touched.iban && successes.iban && form.iban ? (
                            <p className="text-emerald-700 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                              <Check size={13} className="shrink-0 text-emerald-600" strokeWidth={3} /> {successes.iban}
                            </p>
                          ) : null}
                        </div>

                      </div>

                      {/* Premium Dynamic Virtual Bank Card */}
                      <div className="lg:col-span-5 flex justify-center items-center w-full">
                        <div className="w-full max-w-sm sm:max-w-md min-h-[190px] sm:h-52 rounded-2xl sm:rounded-[2rem] bg-gradient-to-tr from-[var(--primary)] via-[var(--primary)] to-[var(--primary)] text-white p-5 sm:p-6 shadow-xl relative overflow-hidden border border-[var(--gold)]/20 flex flex-col justify-between">
                          <div className="absolute inset-0 opacity-10 bg-gradient-to-b from-white to-transparent pattern-overlay"></div>
                          
                          <div className="flex justify-between items-start mb-4">
                            <div className="text-right">
                              <span className="text-[9px] sm:text-[10px] text-white/50 block">الجهة المانحة</span>
                              <span className="text-xs sm:text-sm font-black text-[var(--gold)]" style={{ fontFamily: 'var(--font-body)' }}>الوليد للإنسانية</span>
                            </div>
                            <div className="w-9 h-6 sm:w-10 sm:h-7 rounded bg-gradient-to-r from-amber-400 to-yellow-200 opacity-90 shadow"></div>
                          </div>

                          <div className="mb-3">
                            <span className="text-[8px] sm:text-[9px] text-white/50 block">البنك المسجل للاستلام</span>
                            <span className="text-sm sm:text-base font-black text-[var(--gold)] tracking-wide" style={{ fontFamily: 'var(--font-body)' }}>
                              {form.bankName === 'آخر' ? (form.otherBankName || 'أخرى') : (form.bankName || 'لم يتم تحديد البنك')}
                            </span>
                          </div>

                          <div className="mb-3 font-mono text-xs sm:text-sm md:text-base font-black text-[var(--gold)] tracking-wider whitespace-nowrap overflow-hidden text-ellipsis" dir="ltr">
                            {form.iban || 'SA00 0000 0000 0000 0000 0000'}
                          </div>

                          <div className="flex justify-between items-end pt-1">
                            <div className="min-w-0 pr-2">
                              <span className="text-[8px] text-white/40 block">المستفيد</span>
                              <span className="text-[11px] sm:text-xs font-bold text-white tracking-wide max-w-[170px] sm:max-w-[200px] block truncate" style={{ fontFamily: 'var(--font-body)' }}>
                                {form.fullName || 'الاسم الكامل لمقدم الطلب'}
                              </span>
                            </div>
                            <div className="text-[9px] sm:text-[10px] font-black text-[var(--gold)] px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 uppercase font-mono shrink-0">
                              BANK CARD
                            </div>
                          </div>
                        </div>
                      </div>

                    </div>
                  </div>

                  {/* Case Description */}
                  <div className="pt-6 border-t border-[var(--primary)]/5">
                    <label className={labelClass}>تفاصيل الحالة <span className="text-rose-500">*</span></label>
                    <p className="text-[11px] sm:text-xs text-slate-400 mb-2.5 sm:mb-3">يرجى كتابة شرح ومفصل عن ظروف المعيشة والدوافع لتقديم هذا الطلب، لضمان دراسة الحالة بشكل كامل.</p>
                    <div className={`${getContainerStyle('description')} rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 relative`}>
                      <div className="absolute top-3.5 sm:top-4 right-3.5 sm:right-4 text-[var(--primary)]/40 pointer-events-none">
                        <FileText size={18} />
                      </div>
                      <textarea
                        className="w-full pr-8 sm:pr-10 bg-transparent outline-none text-xs sm:text-sm font-semibold text-[var(--primary)] leading-relaxed placeholder:text-slate-400"
                        name="description"
                        value={form.description}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        rows={5}
                        placeholder="الرجاء كتابة وصف شامل لظروف الحالة والطلب بالتفصيل هنا..."
                        style={{ resize: 'vertical' }}
                      />
                    </div>
                    {errors.description ? (
                      <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                        <AlertCircle size={13} className="shrink-0 text-rose-500" /> {errors.description}
                      </p>
                    ) : touched.description && successes.description && form.description ? (
                      <p className="text-emerald-700 text-[11px] sm:text-xs font-bold mt-1.5 flex items-center gap-1">
                        <Check size={13} className="shrink-0 text-emerald-600" strokeWidth={3} /> {successes.description}
                      </p>
                    ) : null}
                  </div>
                </div>

              {/* STEP 3: Review and Confirmation */}
                <div className="space-y-8 sm:space-y-10">
                  <div className="text-right pb-4 border-b border-[var(--primary)]/5 flex items-center gap-3 sm:gap-4">
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-[var(--primary)]/5 flex items-center justify-center text-[var(--gold)] shrink-0">
                      <FileText size={22} />
                    </div>
                    <div>
                      <h2 className="text-lg sm:text-xl md:text-2xl font-black text-[var(--primary)]">مراجعة الطلب</h2>
                      <p className="text-[11px] sm:text-xs text-[var(--primary)]/60 mt-0.5">يرجى مراجعة كافة التفاصيل المسجلة بدقة قبل الاعتماد النهائي.</p>
                    </div>
                  </div>

                  {/* Structured Review Panel */}
                  <div className="bg-[var(--background)] rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 border border-[var(--primary)]/10 space-y-6 sm:space-y-8">
                    
                    {/* Part 1: Beneficiary Data */}
                    <div>
                      <h4 className="flex items-center gap-2 text-[var(--primary)] font-black text-sm sm:text-base md:text-lg mb-3 sm:mb-4 pb-2 border-b border-[var(--primary)]/10">
                        <span className="w-1.5 h-4 bg-[var(--gold)] rounded-full"></span> بيانات المستفيد والدولة
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
                        <div className="bg-white/60 p-3 sm:p-3.5 rounded-xl border border-[var(--primary)]/5">
                          <span className="text-[10px] text-[var(--primary)]/50 block font-bold">الدولة / الجنسية</span>
                          <span className="text-xs sm:text-sm font-black text-[var(--primary)] block mt-0.5">{form.country}</span>
                        </div>
                        <div className="bg-white/60 p-3 sm:p-3.5 rounded-xl border border-[var(--primary)]/5">
                          <span className="text-[10px] text-[var(--primary)]/50 block font-bold">الاسم الكامل</span>
                          <span className="text-xs sm:text-sm font-black text-[var(--primary)] block mt-0.5 break-words">{form.fullName}</span>
                        </div>
                        <div className="bg-white/60 p-3 sm:p-3.5 rounded-xl border border-[var(--primary)]/5">
                          <span className="text-[10px] text-[var(--primary)]/50 block font-bold">رقم الهوية / الجواز</span>
                          <span className="text-xs sm:text-sm font-black text-[var(--primary)] block mt-0.5 break-words font-mono">{form.idNumber}</span>
                        </div>
                        <div className="bg-white/60 p-3 sm:p-3.5 rounded-xl border border-[var(--primary)]/5">
                          <span className="text-[10px] text-[var(--primary)]/50 block font-bold">الحالة الاجتماعية</span>
                          <span className="text-xs sm:text-sm font-black text-[var(--primary)] block mt-0.5">{form.maritalStatus}</span>
                        </div>
                        <div className="bg-white/60 p-3 sm:p-3.5 rounded-xl border border-[var(--primary)]/5">
                          <span className="text-[10px] text-[var(--primary)]/50 block font-bold">رقم الجوال</span>
                          <span className="text-xs sm:text-sm font-black text-[var(--primary)] block mt-0.5 font-mono" dir="ltr">{form.phone}</span>
                        </div>
                      </div>
                    </div>

                    {/* Part 2: Program and account */}
                    <div className="pt-4 border-t border-[var(--primary)]/10">
                      <h4 className="flex items-center gap-2 text-[var(--primary)] font-black text-sm sm:text-base md:text-lg mb-3 sm:mb-4 pb-2 border-b border-[var(--primary)]/10">
                        <span className="w-1.5 h-4 bg-[var(--gold)] rounded-full"></span> تفاصيل البرنامج الإنساني والحساب البنكي
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
                        <div className="bg-white/60 p-3 sm:p-3.5 rounded-xl border border-[var(--primary)]/5">
                          <span className="text-[10px] text-[var(--primary)]/50 block font-bold">البرنامج الإنساني المستهدف</span>
                          <span className="text-xs sm:text-sm font-black text-[var(--gold)] block mt-0.5">{form.requestType}</span>
                        </div>
                        <div className="bg-white/60 p-3 sm:p-3.5 rounded-xl border border-[var(--primary)]/5">
                          <span className="text-[10px] text-[var(--primary)]/50 block font-bold">العنوان / المدينة</span>
                          <span className="text-xs sm:text-sm font-black text-[var(--primary)] block mt-0.5">{form.city}</span>
                        </div>
                        <div className="bg-white/60 p-3 sm:p-3.5 rounded-xl border border-[var(--primary)]/5">
                          <span className="text-[10px] text-[var(--primary)]/50 block font-bold">اسم البنك</span>
                          <span className="text-xs sm:text-sm font-black text-[var(--primary)] block mt-0.5">
                            {form.bankName === 'آخر' ? (form.otherBankName || 'غير محدد') : (form.bankName || 'غير محدد')}
                          </span>
                        </div>
                        <div className="sm:col-span-2 lg:col-span-3 bg-white/60 p-3 sm:p-3.5 rounded-xl border border-[var(--primary)]/5">
                          <span className="text-[10px] text-[var(--primary)]/50 block font-bold">رقم الحساب الدولي (IBAN)</span>
                          <span className="text-xs sm:text-sm font-black text-[var(--primary)] block mt-0.5 font-mono break-all" dir={form.iban ? 'ltr' : 'rtl'}>{form.iban || 'غير محدد'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Part 3: Description text block */}
                    <div className="pt-4 border-t border-[var(--primary)]/10">
                      <span className="text-[10px] sm:text-xs text-[var(--primary)]/50 block font-bold mb-2">وصف وشرح تفاصيل الحالة</span>
                      <div className="bg-white p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border border-[var(--primary)]/10 text-xs sm:text-sm font-semibold text-[var(--primary)] leading-relaxed break-words">
                        {form.description}
                      </div>
                    </div>

                  </div>

                  {/* Declaration and Legal Consent Banner */}
                  <div
                    onClick={() => {
                      setAgreed(!agreed);
                      if (errors.agreed) setErrors(prev => ({ ...prev, agreed: '' }));
                    }}
                    className={`p-4 sm:p-6 rounded-xl sm:rounded-2xl border-2 cursor-pointer transition-all duration-300 flex items-start gap-3 sm:gap-4 ${
                      errors.agreed 
                        ? 'border-rose-400 bg-rose-50/20' 
                        : agreed 
                          ? 'border-[var(--primary)]/25 bg-[var(--primary)]/5' 
                          : 'border-[var(--primary)]/15 bg-white hover:border-[var(--primary)]/35'
                    }`}
                  >
                    <button
                      type="button"
                      className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg flex items-center justify-center border transition-all shrink-0 mt-0.5 ${
                        agreed ? 'bg-[var(--gold)] text-white border-[var(--gold)]' : 'border-slate-300 bg-white'
                      }`}
                    >
                      {agreed && <Check size={14} strokeWidth={3} />}
                    </button>
                    <div>
                      <h4 className="text-xs sm:text-sm font-black text-[var(--primary)] mb-1">إقرار صحة البيانات وأحكام تقديم الطلبات</h4>
                      <p className="text-[11px] sm:text-xs text-[var(--primary)]/70 leading-relaxed">
                        أقر أنا مقدم الطلب بأن كافة البيانات المدخلة والمستندات المرفقة هي صحيحة وتحت مسؤوليتي الكاملة. كما أوافق على شروط استحقاق الدعم الإنساني المعمول بها في مؤسسة الوليد للإنسانية وتخويل المؤسسة بالتحقق من صحة المستندات بالتكامل مع الجهات المختصة.
                      </p>
                      {errors.agreed && <p className="text-rose-600 text-[11px] sm:text-xs font-bold mt-2 flex items-center gap-1"><AlertCircle size={12} /> {errors.agreed}</p>}
                    </div>
                  </div>

                  {/* Error Box if Submission Failed */}
                  {submitError && (
                    <div className="p-3.5 sm:p-4 bg-rose-50 border border-rose-100 rounded-xl sm:rounded-2xl flex items-center gap-2.5 sm:gap-3 text-rose-800 text-xs font-bold">
                      <AlertCircle className="shrink-0 text-rose-500" size={17} />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {/* Submission Flow Footers */}
                  <div className="pt-6 sm:pt-8 border-t border-[var(--primary)]/5 flex justify-end">
                    <button 
                      type="submit" 
                      disabled={isSubmitting}
                      className="w-full sm:w-auto sm:min-w-[260px] px-6 sm:px-8 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl bg-gradient-to-l from-[var(--primary)] to-[var(--primary)] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all hover:scale-[1.01] active:scale-[0.98] shadow-lg shadow-[var(--primary)]/10 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {isSubmitting ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          <span>جاري التحقق وإرسال الطلب...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck size={18} className="text-[var(--gold)]" />
                          <span>اعتماد وإرسال الطلب نهائياً</span>
                        </>
                      )}
                    </button>
                  </div>

                </div>
          </form>

        </div>

        {/* Persuasive In-Page WhatsApp Assistance Card */}
        <WhatsAppSupport 
          fullName={form.fullName} 
          requestType={form.requestType} 
          variant="card" 
        />

      </div>

      {/* Floating WhatsApp Quick Consultation Widget */}
      <WhatsAppSupport 
        fullName={form.fullName} 
        requestType={form.requestType} 
        variant="floating" 
      />
    </div>
  );
}
