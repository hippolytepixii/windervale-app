import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { LegalDocument } from '../../types';
import { Check, ArrowRight, ShieldCheck, Upload, Camera, AlertCircle, Eye, EyeOff, Link as LinkIcon, X } from 'lucide-react';

interface OnboardingFlowProps {
  onComplete: () => void;
  onLoginClick?: () => void;
}

const DISCIPLINES = [
  'Filmmaker', 'Director', 'Cinematographer', 'Musician', 'Sound Artist',
  'Photographer', 'Writer', 'Visual Artist', 'Designer', 'Editor',
  'Scenographer', 'Dramaturg', 'Creative Coder'
];

const MEDIUMS_LIST = [
  '16mm Film', '35mm Stills', 'Super 8', 'Tape Loops', 'Modular Synth',
  'Darkroom Printing', 'Risograph', 'Foley & Field Audio', 'Large Format 4x5',
  'Screenwriting', 'Two-Channel Video', 'Creative Code'
];

const ID_TYPES = [
  { id: 'passport', label: 'Passport' },
  { id: 'national_id', label: 'National Identity Card' },
  { id: 'drivers_license', label: "Driver's License" },
  { id: 'voter_id', label: 'Voter ID Card' },
];

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ onComplete }) => {
  const { register, login, oauthLogin } = useAuth();
  const [step, setStep] = useState<'identity' | 'media_id' | 'practice' | 'offer_seek' | 'covenants' | 'login'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('login') === 'true' || params.get('mode') === 'login' || window.location.hash.includes('login')) {
        return 'login';
      }
      if (localStorage.getItem('windervale_last_email')) {
        return 'login';
      }
    }
    return 'identity';
  });

  // OAuth State
  const [oauthModalOpen, setOauthModalOpen] = useState(false);
  const [oauthProvider, setOauthProvider] = useState<'google' | 'apple'>('google');
  const [oauthStep, setOauthStep] = useState<'email' | 'password'>('email');
  const [oauthEmail, setOauthEmail] = useState('');
  const [oauthPassword, setOauthPassword] = useState('');
  const [oauthName, setOauthName] = useState('');
  const [showOauthPassword, setShowOauthPassword] = useState(false);
  const [oauthKeepSignedIn, setOauthKeepSignedIn] = useState(true);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [applicationNotice, setApplicationNotice] = useState<string | null>(null);

  // Password & Account Recovery Modal State (Email, Google, Apple)
  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
  const [recoveryProvider, setRecoveryProvider] = useState<'email' | 'google' | 'apple'>('email');
  const [recoveryTab, setRecoveryTab] = useState<'request' | 'redeem'>('request');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('');
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);

  // Existing Account Detection Notice
  const [existingAccountNotice, setExistingAccountNotice] = useState<{ name: string; status: string } | null>(null);
  const [checkingEmail, setCheckingEmail] = useState(false);

  // Restore saved monograph draft so applicants never lose their work
  const savedDraft = (() => {
    try {
      const raw = sessionStorage.getItem('windervale_admission_draft');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })();

  // Step 1: Identity (All Mandatory)
  const [name, setName] = useState<string>(savedDraft.name || '');
  const [username, setUsername] = useState<string>(savedDraft.username || '');
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [usernameMessage, setUsernameMessage] = useState<string | null>(null);
  const usernameTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [email, setEmail] = useState<string>(savedDraft.email || '');
  const [password, setPassword] = useState('');
  const [location, setLocation] = useState<string>(savedDraft.location || '');
  const [country, setCountry] = useState<string>(savedDraft.country || '');

  // Step 2: Portrait & ID (All Mandatory)
  const [avatarBase64, setAvatarBase64] = useState<string | null>(null);
  const [avatarFileName, setAvatarFileName] = useState<string>('portrait.jpg');
  const [avatarPublic, setAvatarPublic] = useState(true);
  const [idType, setIdType] = useState<string>(savedDraft.idType || 'passport');
  const [idBase64, setIdBase64] = useState<string | null>(null);
  const [idFileName, setIdFileName] = useState<string | null>(null);

  // Step 3: Practice & Portfolio (All Mandatory)
  const [selectedDisciplines, setSelectedDisciplines] = useState<string[]>(savedDraft.selectedDisciplines || []);
  const [selectedMediums, setSelectedMediums] = useState<string[]>(savedDraft.selectedMediums || []);
  const [showOtherDiscipline, setShowOtherDiscipline] = useState(false);
  const [customDisciplineInput, setCustomDisciplineInput] = useState('');
  const [showOtherMedium, setShowOtherMedium] = useState(false);
  const [customMediumInput, setCustomMediumInput] = useState('');
  const [portfolioLink, setPortfolioLink] = useState<string>(savedDraft.portfolioLink || '');
  const [bio, setBio] = useState<string>(savedDraft.bio || '');

  // Step 4: What Can You Offer & What Do You Want? (All Mandatory)
  const [whatCanYouOffer, setWhatCanYouOffer] = useState<string>(savedDraft.whatCanYouOffer || '');
  const [whatDoYouWant, setWhatDoYouWant] = useState<string>(savedDraft.whatDoYouWant || '');

  // Step 5: Covenants (All Mandatory)
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [acceptGuidelines, setAcceptGuidelines] = useState(false);
  const [legalDocs, setLegalDocs] = useState<LegalDocument[]>([]);

  // Login
  const [loginEmail, setLoginEmail] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('windervale_last_email') || '';
    }
    return '';
  });
  const [loginPassword, setLoginPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const idInputRef = useRef<HTMLInputElement>(null);

  const checkEmailRegistration = async (emailToCheck: string) => {
    const clean = emailToCheck.trim().toLowerCase();
    if (!clean || !clean.includes('@') || !clean.includes('.')) {
      setExistingAccountNotice(null);
      return;
    }
    setCheckingEmail(true);
    try {
      const res = await api.checkEmail(clean);
      if (res.exists) {
        setExistingAccountNotice({
          name: res.name || 'Creative Member',
          status: res.approval_status || 'approved'
        });
      } else {
        setExistingAccountNotice(null);
      }
    } catch {
      setExistingAccountNotice(null);
    } finally {
      setCheckingEmail(false);
    }
  };

  const handleUsernameChange = (val: string) => {
    const clean = val.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20);
    setUsername(clean);
    if (!clean) {
      setUsernameStatus('idle');
      setUsernameMessage(null);
      return;
    }
    if (clean.length < 3) {
      setUsernameStatus('invalid');
      setUsernameMessage('Username must contain at least 3 characters.');
      return;
    }
    setUsernameStatus('checking');
    setUsernameMessage('Checking availability...');
    if (usernameTimerRef.current) clearTimeout(usernameTimerRef.current);
    usernameTimerRef.current = setTimeout(async () => {
      try {
        const res = await api.checkUsername(clean);
        if (res.available) {
          setUsernameStatus('available');
          setUsernameMessage(`✓ @${clean} is available`);
        } else {
          setUsernameStatus('taken');
          setUsernameMessage(res.error || `✗ @${clean} is already claimed.`);
        }
      } catch {
        setUsernameStatus('idle');
      }
    }, 300);
  };

  useEffect(() => {
    api.getLegalDocuments().then(data => {
      setLegalDocs(data.documents || []);
    }).catch(err => console.error(err));
  }, []);

  // Auto-save monograph text draft to sessionStorage so work is never lost
  useEffect(() => {
    try {
      sessionStorage.setItem(
        'windervale_admission_draft',
        JSON.stringify({
          name,
          username,
          email,
          location,
          country,
          idType,
          selectedDisciplines,
          selectedMediums,
          portfolioLink,
          bio,
          whatCanYouOffer,
          whatDoYouWant,
        })
      );
    } catch {}
  }, [name, username, email, location, country, idType, selectedDisciplines, selectedMediums, portfolioLink, bio, whatCanYouOffer, whatDoYouWant]);

  // Normalize & compress large image files client-side into clean JPEG so large phone/DSLR photos upload reliably
  const readNormalizedImage = (file: File, maxDimension = 1400): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.onload = () => {
        const dataUrl = reader.result as string;
        if (!file.type.startsWith('image/')) {
          resolve(dataUrl);
          return;
        }
        const img = new Image();
        img.onload = () => {
          try {
            let { width, height } = img;
            if (width > maxDimension || height > maxDimension) {
              if (width >= height) {
                height = Math.round((height * maxDimension) / width);
                width = maxDimension;
              } else {
                width = Math.round((width * maxDimension) / height);
                height = maxDimension;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(dataUrl);
              return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.86));
          } catch {
            resolve(dataUrl);
          }
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setAvatarFileName(file.name.replace(/\.[^.]+$/, '.jpg'));
    try {
      const normalized = await readNormalizedImage(file, 1200);
      setAvatarBase64(normalized);
    } catch {
      setError('Could not read your portrait photo. Please try a JPG or PNG image.');
    }
  };

  const handleIdFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setIdFileName(file.name);
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      if (file.size > 15 * 1024 * 1024) {
        setError('PDF document is larger than 15 MB. Please upload a smaller PDF or photo.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => setIdBase64(reader.result as string);
      reader.readAsDataURL(file);
      return;
    }
    try {
      const normalized = await readNormalizedImage(file, 1600);
      setIdBase64(normalized);
      setIdFileName(file.name.replace(/\.[^.]+$/, '.jpg'));
    } catch {
      setError('Could not read your ID file. Please upload a JPG, PNG, WEBP, or PDF.');
    }
  };

  const toggleDiscipline = (d: string) => {
    if (selectedDisciplines.includes(d)) {
      setSelectedDisciplines(selectedDisciplines.filter(x => x !== d));
    } else {
      setSelectedDisciplines([...selectedDisciplines, d]);
    }
  };

  const handleAddCustomDiscipline = () => {
    const trimmed = customDisciplineInput.trim();
    if (!trimmed) return;
    if (!selectedDisciplines.includes(trimmed)) {
      setSelectedDisciplines([...selectedDisciplines, trimmed]);
    }
    setCustomDisciplineInput('');
  };

  const removeCustomDiscipline = (d: string) => {
    setSelectedDisciplines(selectedDisciplines.filter((x) => x !== d));
  };

  const toggleMedium = (m: string) => {
    if (selectedMediums.includes(m)) {
      setSelectedMediums(selectedMediums.filter(x => x !== m));
    } else {
      setSelectedMediums([...selectedMediums, m]);
    }
  };

  const handleAddCustomMedium = () => {
    const trimmed = customMediumInput.trim();
    if (!trimmed) return;
    if (!selectedMediums.includes(trimmed)) {
      setSelectedMediums([...selectedMediums, trimmed]);
    }
    setCustomMediumInput('');
  };

  const removeCustomMedium = (m: string) => {
    setSelectedMediums(selectedMediums.filter((x) => x !== m));
  };

  const handleAdvanceFromIdentity = async () => {
    setError(null);
    if (!name.trim()) {
      setError('Full Name / Mononym is mandatory.');
      return;
    }
    const cleanUser = username.trim().toLowerCase().replace(/^@/, '');
    if (!cleanUser) {
      setError('Unique username / handle is mandatory.');
      return;
    }
    if (!/^[a-z0-9_-]{3,20}$/.test(cleanUser)) {
      setError('Username must be 3-20 characters long and contain only lowercase letters, numbers, underscores, or hyphens.');
      return;
    }
    try {
      const uRes = await api.checkUsername(cleanUser);
      if (!uRes.available) {
        setUsernameStatus('taken');
        setUsernameMessage(`✗ @${cleanUser} is already claimed.`);
        setError(`The username @${cleanUser} is already claimed. Please choose another unique handle.`);
        return;
      }
      setUsernameStatus('available');
    } catch {}
    if (!email.trim() || !email.includes('@')) {
      setError('A valid Email Address is mandatory.');
      return;
    }
    if (password.length < 8) {
      setError('Password is mandatory and must contain at least 8 characters.');
      return;
    }
    if (!location.trim()) {
      setError('City / Base is mandatory.');
      return;
    }
    if (!country.trim()) {
      setError('Country is mandatory.');
      return;
    }

    try {
      const res = await api.checkEmail(email.trim().toLowerCase());
      if (res.exists) {
        setLoginEmail(email.trim().toLowerCase());
        setExistingAccountNotice({
          name: res.name || 'Creative Member',
          status: res.approval_status || 'approved'
        });
        setError('This email is already registered on Windervale. Please sign in below.');
        return;
      }
    } catch {}

    setStep('media_id');
  };

  const handleAdvanceFromMedia = () => {
    setError(null);
    if (!avatarBase64) {
      setError('Monograph portrait photo is mandatory. Please upload a photo to establish your dossier.');
      return;
    }
    if (!idBase64) {
      setError('Government ID document is mandatory for human verification.');
      return;
    }
    setStep('practice');
  };

  const handleAdvanceFromPractice = () => {
    setError(null);
    let nextDisciplines = [...selectedDisciplines];
    if (customDisciplineInput.trim()) {
      const trimmed = customDisciplineInput.trim();
      if (!nextDisciplines.includes(trimmed)) {
        nextDisciplines.push(trimmed);
      }
      setCustomDisciplineInput('');
    }

    if (nextDisciplines.length === 0) {
      setError('Selecting at least one creative discipline is mandatory.');
      return;
    }

    let nextMediums = [...selectedMediums];
    if (customMediumInput.trim()) {
      const trimmed = customMediumInput.trim();
      if (!nextMediums.includes(trimmed)) {
        nextMediums.push(trimmed);
      }
      setCustomMediumInput('');
    }

    if (nextMediums.length === 0) {
      setError('Selecting at least one physical medium or tool is mandatory.');
      return;
    }

    if (!portfolioLink.trim()) {
      setError('Portfolio or archive link is mandatory.');
      return;
    }

    if (bio.trim().length < 15) {
      setError('Monograph statement / bio is mandatory (minimum 15 characters).');
      return;
    }

    setSelectedDisciplines(nextDisciplines);
    setSelectedMediums(nextMediums);
    setStep('offer_seek');
  };

  const handleAdvanceFromOfferSeek = () => {
    setError(null);
    if (whatCanYouOffer.trim().length < 10) {
      setError('Describing what you can offer is mandatory (at least 10 characters).');
      return;
    }
    if (whatDoYouWant.trim().length < 10) {
      setError('Describing what you seek in collaboration is mandatory (at least 10 characters).');
      return;
    }
    setStep('covenants');
  };

  const handleRegisterSubmit = async () => {
    // Comprehensive pre-submission validation of all mandatory folios
    if (!name.trim() || !username.trim() || !email.trim() || password.length < 8 || !location.trim() || !country.trim()) {
      setError('All fields in Folio 01 (Identity & Handle) are mandatory.');
      setStep('identity');
      return;
    }
    if (!avatarBase64 || !idBase64) {
      setError('Both a monograph portrait and government ID document are mandatory.');
      setStep('media_id');
      return;
    }
    if (selectedDisciplines.length === 0 || selectedMediums.length === 0 || !portfolioLink.trim() || bio.trim().length < 15) {
      setError('All fields in Folio 03 (Practice & Monograph) are mandatory.');
      setStep('practice');
      return;
    }
    if (whatCanYouOffer.trim().length < 10 || whatDoYouWant.trim().length < 10) {
      setError('Both collaboration inquiries in Folio 04 are mandatory (minimum 10 characters each).');
      setStep('offer_seek');
      return;
    }
    if (!acceptTerms || !acceptPrivacy || !acceptGuidelines) {
      setError('Explicit acceptance of all three founding covenants is mandatory.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      let uploadedAvatarUrl: string | undefined = undefined;
      let uploadedIdUrl: string | undefined = undefined;

      if (avatarBase64) {
        try {
          const upRes = await api.uploadFile(avatarBase64, avatarFileName || 'portrait.jpg', 'avatar');
          uploadedAvatarUrl = upRes.url;
        } catch (uErr: any) {
          console.error('Avatar upload failed', uErr);
          throw new Error(`Portrait upload failed: ${uErr?.message || 'Please re-upload a JPG or PNG portrait photo.'}`);
        }
      }

      if (idBase64) {
        try {
          const upIdRes = await api.uploadFile(idBase64, idFileName || 'gov_id.jpg', 'id_document');
          uploadedIdUrl = upIdRes.url;
        } catch (idErr: any) {
          console.error('ID upload failed', idErr);
          throw new Error(`ID document upload failed: ${idErr?.message || 'Please re-upload a JPG, PNG, or PDF ID document.'}`);
        }
      }

      const selectedWorksPayload = portfolioLink.trim() ? [
        {
          title: 'Primary Portfolio & Works Archive',
          year: new Date().getFullYear().toString(),
          role: selectedDisciplines[0] || 'Creative Lead',
          description: whatCanYouOffer.trim(),
          link: portfolioLink.trim().startsWith('http') ? portfolioLink.trim() : `https://${portfolioLink.trim()}`
        }
      ] : [];

      await register({
        username: username.trim().toLowerCase().replace(/^@/, ''),
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        location: location.trim(),
        country: country.trim(),
        bio: bio.trim(),
        disciplines: selectedDisciplines,
        practices: selectedMediums,
        collaboration_interests: whatDoYouWant.trim(),
        offerings: whatCanYouOffer.trim(),
        portfolio_url: portfolioLink.trim(),
        selected_works: selectedWorksPayload,
        avatar_url: uploadedAvatarUrl,
        avatar_public: avatarPublic ? 1 : 0,
        id_document_url: uploadedIdUrl,
        id_document_type: idType,
        acceptances: {
          terms: true,
          termsVersion: '1.0',
          privacy: true,
          privacyVersion: '1.0',
          guidelines: true,
          guidelinesVersion: '1.0',
        },
      });

      sessionStorage.removeItem('windervale_admission_draft');
      localStorage.setItem('windervale_last_email', email.trim().toLowerCase());
      localStorage.setItem('windervale_entered', 'true');
      sessionStorage.setItem('windervale_entered', 'true');

      onComplete();
    } catch (err: any) {
      setError(err.message || 'Registration failed. Your form entries are preserved - please check the error and try transmitting again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDirectLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword) return;
    setError(null);
    setLoading(true);
    try {
      const cleanEmail = loginEmail.trim().toLowerCase();
      await login(cleanEmail, loginPassword);
      localStorage.setItem('windervale_last_email', cleanEmail);
      localStorage.setItem('windervale_entered', 'true');
      sessionStorage.setItem('windervale_entered', 'true');
      onComplete();
    } catch (err: any) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenOAuth = (provider: 'google' | 'apple') => {
    setOauthProvider(provider);
    setOauthStep('email');
    setOauthEmail((email || loginEmail || '').trim());
    setOauthPassword('');
    setOauthName((name || '').trim());
    setShowOauthPassword(false);
    setOauthError(null);
    setOauthLoading(false);
    setOauthModalOpen(true);
  };

  const handleOpenRecovery = (provider: 'email' | 'google' | 'apple', prefillEmail?: string) => {
    setOauthModalOpen(false);
    setRecoveryProvider(provider);
    setRecoveryTab('request');
    setRecoveryEmail((prefillEmail || oauthEmail || loginEmail || email || '').trim());
    setRecoveryCode('');
    setRecoveryNewPassword('');
    setShowRecoveryPassword(false);
    setRecoveryError(null);
    setRecoverySuccess(null);
    setRecoveryLoading(false);
    setRecoveryModalOpen(true);
  };

  const handleRequestPasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = recoveryEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setRecoveryError('Please enter a valid email address.');
      return;
    }
    setRecoveryLoading(true);
    setRecoveryError(null);
    setRecoverySuccess(null);
    try {
      const res = await api.requestPasswordReset(cleanEmail, recoveryProvider);
      setRecoverySuccess(res.message);
      if (res.autoSent) {
        setRecoveryTab('redeem');
      }
    } catch (err: any) {
      setRecoveryError(err.message || 'Unable to submit recovery request right now.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleCompletePasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = recoveryEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setRecoveryError('Please enter your account email address.');
      return;
    }
    if (!recoveryCode.trim()) {
      setRecoveryError('Please enter the recovery code from Windervale.');
      return;
    }
    if (recoveryNewPassword.length < 8) {
      setRecoveryError('New password must be at least 8 characters long.');
      return;
    }
    setRecoveryLoading(true);
    setRecoveryError(null);
    setRecoverySuccess(null);
    try {
      const res = await api.completePasswordReset(cleanEmail, recoveryCode.trim(), recoveryNewPassword);
      setRecoverySuccess(res.message || 'Password updated! You can now sign in.');
      setLoginEmail(cleanEmail);
      setLoginPassword('');
      setTimeout(() => {
        setRecoveryModalOpen(false);
        setStep('login');
        setApplicationNotice('Password updated successfully. Please sign in with your new password below.');
      }, 1400);
    } catch (err: any) {
      setRecoveryError(err.message || 'Invalid or expired recovery code.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleGoogleEmailNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oauthEmail.trim() || !oauthEmail.includes('@')) {
      setOauthError('Enter a valid email address');
      return;
    }
    setOauthError(null);
    setOauthStep('password');
  };

  const handleOAuthFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oauthPassword.trim()) {
      setOauthError('Enter your password');
      return;
    }
    if (oauthProvider === 'apple' && (!oauthEmail.trim() || !oauthEmail.includes('@'))) {
      setOauthError('Enter a valid Apple ID email address');
      return;
    }
    setOauthError(null);
    setOauthLoading(true);

    try {
      let finalName = oauthName.trim();
      if (!finalName) {
        const usernamePart = oauthEmail.split('@')[0] || 'Creative';
        finalName = usernamePart
          .replace(/[._-]/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
      }

      const result = await oauthLogin(oauthProvider, {
        email: oauthEmail.trim().toLowerCase(),
        password: oauthPassword,
        name: finalName,
      });

      setOauthModalOpen(false);

      if (result && result.isNewUser) {
        if (step === 'login') {
          setOauthError(`No registered account found for ${result.email || oauthEmail}. If you registered with password, please sign in above. Otherwise, select 'New Admission' to submit an application.`);
          return;
        }
        // Not registered yet: route to the portrait & verification page
        setEmail(result.email || oauthEmail.trim().toLowerCase());
        setName(result.name || finalName);
        setPassword(oauthPassword);
        setStep('media_id');
        setError(null);
        setApplicationNotice(`Authenticated as ${result.email || oauthEmail}. Please complete your monograph portrait & identity verification below.`);
      } else {
        // Already registered practitioner enters!
        localStorage.setItem('windervale_last_email', oauthEmail.trim().toLowerCase());
        localStorage.setItem('windervale_entered', 'true');
        sessionStorage.setItem('windervale_entered', 'true');
        onComplete();
      }
    } catch (err: any) {
      setOauthError(err.message || 'Authentication protocol failed. Please check credentials.');
    } finally {
      setOauthLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fbf6f0] text-black p-4 sm:p-6 md:p-10 flex flex-col justify-center items-center select-none film-grain">
      {/* 
        Arthouse Cinema Magazine Questionnaire Container
        Palette: Pantone Glistening Grape (#000000), Stark Black, Crisp Ivory
        Boxes: Bold Black Borders (border-[2.5px] border-black)
        Fonts: Fraunces & Syne
      */}
      <div className="w-full max-w-md md:max-w-2xl lg:max-w-3xl mx-auto bg-white border-[2.5px] border-black p-6 sm:p-8 md:p-10 relative">
        {/* Mode Selector Tabs: Member Sign In vs Admission Application */}
        <div className="grid grid-cols-2 gap-2 mb-5">
          <button
            type="button"
            onClick={() => {
              setStep('login');
              setError(null);
              setApplicationNotice(null);
            }}
            className={`py-2 px-3 font-arthouse font-bold text-xs uppercase tracking-wider border-[2px] border-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              step === 'login'
                ? 'bg-black text-white shadow-[2px_2px_0px_#000000]'
                : 'bg-[#fbf6f0] text-black hover:bg-white'
            }`}
          >
            <span>MEMBER SIGN IN</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStep('identity');
              setError(null);
              setApplicationNotice(null);
            }}
            className={`py-2 px-3 font-arthouse font-bold text-xs uppercase tracking-wider border-[2px] border-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              step !== 'login'
                ? 'bg-black text-white shadow-[2px_2px_0px_#000000]'
                : 'bg-[#fbf6f0] text-black hover:bg-white'
            }`}
          >
            <span>NEW ADMISSION</span>
          </button>
        </div>

        {/* Folio / Step Tracker */}
        <div className="flex items-center justify-between border-b-[2.5px] border-black pb-3 mb-5 font-mono text-[10px]">
          <span className="font-bold text-black tracking-widest uppercase">
            {step === 'login' ? 'WINDERVALE ACCESS' : 'WINDERVALE ADMISSION'}
          </span>
          <span className="font-mono text-[10px] font-bold text-white bg-[#000000] px-2 py-0.5 uppercase tracking-wider">
            {step === 'identity' && 'FOLIO 01 : IDENTITY'}
            {step === 'media_id' && 'FOLIO 02 : PORTRAIT & VERIFICATION'}
            {step === 'practice' && 'FOLIO 03 : PRACTICE & DISCIPLINES'}
            {step === 'offer_seek' && 'FOLIO 04 : COLLABORATION'}
            {step === 'covenants' && 'FOLIO 05 : COVENANTS'}
            {step === 'login' && 'MEMBER SIGN IN'}
          </span>
        </div>

        {applicationNotice && (
          <div className="mb-4 p-3.5 bg-[#000000] text-white font-mono text-xs flex items-center gap-2.5 border-[2px] border-black shadow-[2px_2px_0px_#000000]">
            <ShieldCheck className="w-4 h-4 text-white shrink-0" />
            <div className="space-y-0.5">
              <span className="font-bold uppercase tracking-wider block">APPLICATION REQUIRED</span>
              <span className="text-[11px] text-white/90">{applicationNotice}</span>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3.5 bg-[#722F37] text-white font-mono text-xs flex items-center gap-2.5 border-[2px] border-black shadow-[2px_2px_0px_#000]">
            <AlertCircle className="w-4 h-4 text-white shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1: IDENTITY */}
        {step === 'identity' && (
          <div className="space-y-4 animate-editorial-fade">
            {/* Existing Account Detected Banner */}
            {existingAccountNotice ? (
              <div className="p-3.5 bg-[#000000] text-white border-[2px] border-black flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-[2px_2px_0px_#000000]">
                <div className="space-y-0.5">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider block">
                    ACCOUNT ALREADY REGISTERED
                  </span>
                  <p className="font-fun text-xs text-white/95 leading-snug">
                    Welcome back, <strong>{existingAccountNotice.name}</strong>. Your account is already registered ({existingAccountNotice.status === 'approved' ? 'Approved Member' : 'Under Review'}).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLoginEmail(email.trim().toLowerCase());
                    setStep('login');
                    setError(null);
                  }}
                  className="px-3.5 py-1.5 bg-white text-black hover:bg-black hover:text-white font-arthouse font-bold text-xs uppercase tracking-wider border border-black cursor-pointer transition-colors shrink-0"
                >
                  Sign In with Password &rarr;
                </button>
              </div>
            ) : (
              /* Already Registered Notice */
              <div className="p-3 bg-[#000000]/10 border border-[#000000] flex items-center justify-between text-xs">
                <span className="font-mono text-black text-[11px] font-medium">Already registered or approved?</span>
                <button
                  type="button"
                  onClick={() => setStep('login')}
                  className="font-mono font-bold uppercase text-[#000000] hover:underline cursor-pointer text-xs"
                >
                  Member Sign In &rarr;
                </button>
              </div>
            )}

            <div className="space-y-1">
              <h2 className="font-fun font-bold text-2xl text-black leading-tight lowercase">
                creative identity
              </h2>
              <p className="font-fun italic text-xs text-black/75 leading-snug">
                Establish your practitioner monograph on the independent network. All fields are mandatory.
              </p>
            </div>

            {/* Social Authentication */}
            <div className="pt-2 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenOAuth('google')}
                  className="w-full py-2.5 px-3 bg-white border-[2px] border-black hover:bg-[#000000] hover:text-white text-black font-arthouse font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"/>
                    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
                  </svg>
                  <span>Continue with Google</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenOAuth('apple')}
                  className="w-full py-2.5 px-3 bg-black text-white border-[2px] border-black hover:bg-[#000000] font-arthouse font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 170 170">
                    <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.07-7.64-7.85-11.83-14.34-5.96-9.14-10.4-19.34-13.32-30.59-2.92-11.25-4.39-21.73-4.39-31.43 0-14.3 3.6-26.15 10.79-35.53 7.2-9.39 16.22-14.15 27.07-14.28 5.75 0 11.75 1.57 18 4.7 6.25 3.13 10.37 4.77 12.38 4.92 1.63-.26 5.86-1.89 12.69-4.89 6.83-3 12.98-4.32 18.45-3.96 14.13.78 25.13 5.85 33.02 15.22-11.64 7.07-17.3 16.73-17 28.98.3 9.4 3.99 17.26 11.06 23.59 7.07 6.33 15.35 10.05 24.84 11.16-2.18 6.53-4.68 13.06-7.5 19.59zM119.22 31.84c0-7.72 2.76-14.93 8.28-21.64 5.53-6.7 12.39-10.47 20.59-11.3 0 .98.05 1.83.16 2.54.1 2.22-.38 4.88-1.44 7.97-1.06 3.09-2.6 6.04-4.62 8.85-4.47 6.07-10.59 9.87-18.35 11.41-.66-4.63-2.2-9.43-4.62-17.83z"/>
                  </svg>
                  <span>Continue with Apple</span>
                </button>
              </div>
              <div className="flex items-center my-3">
                <div className="flex-1 border-t-[1.5px] border-black/20"></div>
                <span className="px-2 font-mono text-[9px] uppercase tracking-wider text-black/70 font-bold">
                  or register manually [all fields required]
                </span>
                <div className="flex-1 border-t-[1.5px] border-black/20"></div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black">
                    Full Name / Mononym
                  </label>
                  <span className="font-mono text-[9px] text-black font-bold uppercase">*Mandatory</span>
                </div>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    const newName = e.target.value;
                    setName(newName);
                    if (!username) {
                      const suggested = newName.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16);
                      if (suggested.length >= 3) {
                        handleUsernameChange(suggested);
                      }
                    }
                  }}
                  placeholder="e.g. Maya Rao"
                  className="w-full bg-white border-[2px] border-black px-3 py-2 text-sm text-black focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black">
                    Unique Username / Handle
                  </label>
                  <span className="font-mono text-[9px] text-black font-bold uppercase">*Mandatory</span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-black/50 select-none">
                    @
                  </span>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => handleUsernameChange(e.target.value)}
                    placeholder="maya_rao"
                    className="w-full bg-white border-[2px] border-black pl-8 pr-28 py-2 font-mono text-sm text-black focus:outline-none lowercase"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                    {usernameStatus === 'checking' && (
                      <span className="font-mono text-[9px] text-black/60 font-bold uppercase px-1.5 py-0.5 animate-pulse">
                        CHECKING...
                      </span>
                    )}
                    {usernameStatus === 'available' && (
                      <span className="font-mono text-[9px] text-black bg-[#fbf6f0] border border-black font-bold uppercase px-1.5 py-0.5">
                        ✓ AVAILABLE
                      </span>
                    )}
                    {usernameStatus === 'taken' && (
                      <span className="font-mono text-[9px] text-white bg-black font-bold uppercase px-1.5 py-0.5">
                        ✗ CLAIMED
                      </span>
                    )}
                    {usernameStatus === 'invalid' && username.length > 0 && (
                      <span className="font-mono text-[9px] text-white bg-black font-bold uppercase px-1.5 py-0.5">
                        MIN 3 CHARS
                      </span>
                    )}
                  </div>
                </div>
                {usernameMessage && (
                  <p className="font-mono text-[10px] mt-1 text-black/80">
                    {usernameMessage}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black">
                    Email Address
                  </label>
                  <span className="font-mono text-[9px] text-black font-bold uppercase">*Mandatory</span>
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (existingAccountNotice) setExistingAccountNotice(null);
                  }}
                  onBlur={() => checkEmailRegistration(email)}
                  placeholder="e.g. maya@independentfilm.org"
                  className="w-full bg-white border-[2px] border-black px-3 py-2 text-sm text-black focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black">
                    Password (Min 8 Characters)
                  </label>
                  <span className="font-mono text-[9px] text-black font-bold uppercase">*Mandatory</span>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full bg-white border-[2px] border-black px-3 py-2 text-sm text-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black">
                      City / Base
                    </label>
                    <span className="font-mono text-[9px] text-black font-bold uppercase">*Mandatory</span>
                  </div>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Mumbai"
                    className="w-full bg-white border-[2px] border-black px-3 py-2 text-sm text-black focus:outline-none"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black">
                      Country
                    </label>
                    <span className="font-mono text-[9px] text-[#000000] font-bold uppercase">*Mandatory</span>
                  </div>
                  <input
                    type="text"
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g. India"
                    className="w-full bg-white border-[2px] border-black px-3 py-2 text-sm text-black focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t-[2px] border-black flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep('login')}
                className="font-mono text-xs text-black/70 hover:text-black underline font-bold cursor-pointer"
              >
                Existing Member? Sign In &rarr;
              </button>
              <button
                type="button"
                disabled={!name.trim() || !email.trim() || !email.includes('@') || password.length < 8 || !location.trim() || !country.trim()}
                onClick={handleAdvanceFromIdentity}
                className="py-2.5 px-5 bg-black hover:bg-[#000000] text-white font-arthouse font-bold text-xs tracking-wider uppercase disabled:opacity-40 flex items-center gap-2 cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
              >
                <span>Continue to Portrait &amp; ID</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: PORTRAIT & GOVERNMENT ID */}
        {step === 'media_id' && (
          <div className="space-y-4 animate-editorial-fade">
            <div className="space-y-1">
              <h2 className="font-fun font-bold text-2xl text-black leading-tight lowercase">
                portrait &amp; verification
              </h2>
              <p className="font-fun italic text-xs text-black/75 leading-snug">
                Upload your monograph portrait and authenticate your identity. Both requirements are mandatory.
              </p>
            </div>

            {/* Profile Picture Upload */}
            <div className="p-3.5 bg-white border-[2px] border-black space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-arthouse text-[10px] uppercase font-bold text-black tracking-wider block">
                  01 : Monograph Portrait Photo
                </span>
                <span className="font-mono text-[9px] text-[#000000] font-bold uppercase">*Mandatory</span>
              </div>
              <div className="flex items-center gap-3.5">
                <div
                  onClick={() => avatarInputRef.current?.click()}
                  className="w-16 h-16 border-[2px] border-dashed border-black bg-[#000000]/10 flex items-center justify-center cursor-pointer hover:bg-[#000000]/20 overflow-hidden shrink-0 group"
                >
                  {avatarBase64 ? (
                    <img src={avatarBase64} alt="Portrait" className="w-full h-full object-cover" />
                  ) : (
                    <Camera className="w-6 h-6 text-black group-hover:scale-110 transition-transform" />
                  )}
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFile}
                    className="hidden"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="font-arthouse text-xs uppercase tracking-wider text-black hover:underline font-bold block"
                  >
                    {avatarBase64 ? 'Replace Photo' : 'Upload Portrait Photo *'}
                  </button>
                  <p className="font-fun italic text-[11px] text-black/70 mt-0.5 leading-snug">
                    Natural light portrait, darkroom still, or creative headshot.
                  </p>
                  {!avatarBase64 && (
                    <span className="font-mono text-[10px] text-[#000000] font-bold block mt-1">
                      [!] Required: Please select and upload your portrait.
                    </span>
                  )}
                </div>
              </div>

              {/* Public Visibility Toggle */}
              <div className="pt-2 border-t-[1.5px] border-black/20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {avatarPublic ? (
                    <Eye className="w-3.5 h-3.5 text-black" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-black/40" />
                  )}
                  <span className="font-fun text-xs text-black font-medium">
                    Show photo publicly on Map &amp; Dossier
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={avatarPublic}
                  onChange={(e) => setAvatarPublic(e.target.checked)}
                  className="w-4 h-4 accent-black cursor-pointer"
                />
              </div>
            </div>

            {/* Government ID Verification Upload */}
            <div className="p-3.5 bg-white border-[2px] border-black space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-arthouse text-[10px] uppercase font-bold text-black tracking-wider">
                  02 : Government ID Document
                </span>
                <span className="font-mono text-[9px] bg-[#000000] text-white px-1.5 py-0.5 uppercase font-bold">
                  *MANDATORY &amp; ENCRYPTED
                </span>
              </div>

              <div>
                <label className="block font-mono text-[9px] uppercase text-black/70 mb-1 font-bold">
                  Document Type
                </label>
                <select
                  value={idType}
                  onChange={(e) => setIdType(e.target.value)}
                  className="w-full bg-[#fbf6f0] border-[2px] border-black text-xs font-sans text-black px-2.5 py-1.5 focus:outline-none"
                >
                  {ID_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div
                onClick={() => idInputRef.current?.click()}
                className="border-[2px] border-dashed border-black hover:bg-black/5 bg-[#fbf6f0] p-3 text-center cursor-pointer transition-colors"
              >
                <input
                  ref={idInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleIdFile}
                  className="hidden"
                />
                {idFileName ? (
                  <div className="flex items-center justify-center gap-2 text-xs font-mono text-black font-bold">
                    <Check className="w-4 h-4 text-black" />
                    <span className="truncate max-w-[200px]">{idFileName}</span>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Upload className="w-5 h-5 text-black mx-auto" />
                    <span className="font-arthouse text-xs uppercase tracking-wider text-black block font-bold">
                      Upload ID Document File / Scan *
                    </span>
                    <span className="font-mono text-[10px] text-[#000000] font-bold block">
                      [!] Required: Passport, Driver's License, or National ID.
                    </span>
                  </div>
                )}
              </div>

              <div className="p-2 bg-[#000000]/10 border-l-[3px] border-[#000000] flex items-start gap-2 text-[10px] font-fun italic text-black leading-relaxed">
                <ShieldCheck className="w-3.5 h-3.5 text-[#000000] shrink-0 mt-0.5" />
                <span>
                  Encrypted at rest. Used solely to verify authentic human identity. Never displayed publicly or shared.
                </span>
              </div>
            </div>

            <div className="pt-4 border-t-[2px] border-black flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep('identity')}
                className="font-mono text-xs text-black/70 hover:text-black font-bold cursor-pointer"
              >
                &larr; Back
              </button>
              <button
                type="button"
                disabled={!avatarBase64 || !idBase64}
                onClick={handleAdvanceFromMedia}
                className="py-2.5 px-5 bg-black hover:bg-[#000000] text-white font-arthouse font-bold text-xs tracking-wider uppercase disabled:opacity-40 flex items-center gap-2 cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
              >
                <span>Continue to Practice &amp; Disciplines</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: PRACTICE, MEDIUMS & PROFILE */}
        {step === 'practice' && (
          <div className="space-y-4 animate-editorial-fade">
            <div className="space-y-1">
              <h2 className="font-fun font-bold text-2xl text-black leading-tight lowercase">
                creative practice &amp; disciplines
              </h2>
              <p className="font-fun italic text-xs text-black/75 leading-snug">
                Select your artistic disciplines, physical mediums, and profile monograph.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-arthouse text-[10px] uppercase font-bold tracking-wider text-black">
                    Disciplines ({selectedDisciplines.length}) <span className="text-[#000000] font-mono">*Mandatory</span>
                  </label>
                  <span className="font-mono text-[9px] text-[#000000] uppercase font-bold">
                    Required for Admission
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {DISCIPLINES.map((d) => {
                    const isSel = selectedDisciplines.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleDiscipline(d)}
                        className={`px-2 py-0.5 text-xs font-arthouse uppercase tracking-wider transition-all cursor-pointer ${
                          isSel
                            ? 'bg-[#000000] text-white font-bold border-[2px] border-black'
                            : 'bg-white text-black border-[1.5px] border-black hover:bg-[#000000]/15'
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}

                  {/* Custom Disciplines Added */}
                  {selectedDisciplines
                    .filter((d) => !DISCIPLINES.includes(d))
                    .map((d) => (
                      <span
                        key={d}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-arthouse uppercase tracking-wider bg-[#000000] text-white font-bold border-[2px] border-black"
                      >
                        <span>{d}</span>
                        <button
                          type="button"
                          onClick={() => removeCustomDiscipline(d)}
                          className="hover:text-black cursor-pointer font-mono text-sm leading-none ml-0.5"
                          title="Remove"
                        >
                          &times;
                        </button>
                      </span>
                    ))}

                  {/* Other Option */}
                  <button
                    type="button"
                    onClick={() => setShowOtherDiscipline(!showOtherDiscipline)}
                    className={`px-2 py-0.5 text-xs font-arthouse uppercase tracking-wider transition-all cursor-pointer ${
                      showOtherDiscipline
                        ? 'bg-black text-white font-bold border-[2px] border-black'
                        : 'bg-white text-black border-[1.5px] border-black hover:bg-black/10'
                    }`}
                  >
                    {showOtherDiscipline ? '- OTHER' : '+ OTHER'}
                  </button>
                </div>

                {/* Custom Discipline Input Field */}
                {showOtherDiscipline && (
                  <div className="flex items-center gap-2 pt-2">
                    <input
                      type="text"
                      value={customDisciplineInput}
                      onChange={(e) => setCustomDisciplineInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomDiscipline();
                        }
                      }}
                      placeholder="Type custom discipline (e.g. Sculptor, Choreographer)..."
                      className="flex-1 bg-white border-[2px] border-black px-3 py-1.5 text-xs font-mono text-black placeholder:text-black/40 focus:outline-none focus:border-[#000000]"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomDiscipline}
                      className="px-3.5 py-1.5 bg-black hover:bg-[#000000] text-white font-mono text-xs uppercase font-bold border-[2px] border-black transition-colors cursor-pointer shrink-0"
                    >
                      + ADD
                    </button>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-arthouse text-[10px] uppercase font-bold tracking-wider text-black">
                    Physical Mediums &amp; Tools ({selectedMediums.length})
                  </label>
                  <span className="font-mono text-[9px] text-[#000000] font-bold uppercase">*Mandatory</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {MEDIUMS_LIST.map((m) => {
                    const isSel = selectedMediums.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleMedium(m)}
                        className={`px-2 py-0.5 text-[11px] font-mono transition-all cursor-pointer ${
                          isSel
                            ? 'bg-black text-white font-bold border-[2px] border-black'
                            : 'bg-white/80 text-black border-[1.5px] border-black/60 hover:border-black'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}

                  {/* Custom Mediums Added */}
                  {selectedMediums
                    .filter((m) => !MEDIUMS_LIST.includes(m))
                    .map((m) => (
                      <span
                        key={m}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono bg-black text-white font-bold border-[2px] border-black"
                      >
                        <span>{m}</span>
                        <button
                          type="button"
                          onClick={() => removeCustomMedium(m)}
                          className="hover:text-[#000000] cursor-pointer font-mono text-sm leading-none ml-0.5"
                          title="Remove"
                        >
                          &times;
                        </button>
                      </span>
                    ))}

                  {/* Other Option */}
                  <button
                    type="button"
                    onClick={() => setShowOtherMedium(!showOtherMedium)}
                    className={`px-2 py-0.5 text-[11px] font-mono transition-all cursor-pointer ${
                      showOtherMedium
                        ? 'bg-black text-white font-bold border-[2px] border-black'
                        : 'bg-white/80 text-black border-[1.5px] border-black/60 hover:border-black'
                    }`}
                  >
                    {showOtherMedium ? '- OTHER' : '+ OTHER'}
                  </button>
                </div>

                {/* Custom Medium Input Field */}
                {showOtherMedium && (
                  <div className="flex items-center gap-2 pt-2">
                    <input
                      type="text"
                      value={customMediumInput}
                      onChange={(e) => setCustomMediumInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomMedium();
                        }
                      }}
                      placeholder="Type custom physical medium or tool (e.g. Cyanotype, Letterpress)..."
                      className="flex-1 bg-white border-[2px] border-black px-3 py-1.5 text-xs font-mono text-black placeholder:text-black/40 focus:outline-none focus:border-black"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomMedium}
                      className="px-3.5 py-1.5 bg-black hover:bg-[#000000] text-white font-mono text-xs uppercase font-bold border-[2px] border-black transition-colors cursor-pointer shrink-0"
                    >
                      + ADD
                    </button>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-arthouse text-[10px] uppercase font-bold tracking-wider text-black">
                    Portfolio / Reel / Archive Link
                  </label>
                  <span className="font-mono text-[9px] text-[#000000] font-bold uppercase">*Mandatory</span>
                </div>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-black absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    required
                    value={portfolioLink}
                    onChange={(e) => setPortfolioLink(e.target.value)}
                    placeholder="https://vimeo.com/... or personal archive link"
                    className="w-full bg-white border-[2px] border-black pl-9 pr-3 py-2 text-xs font-mono text-black focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-arthouse text-[10px] uppercase font-bold tracking-wider text-black">
                    Monograph Statement / Bio (Min 15 Characters)
                  </label>
                  <span className="font-mono text-[9px] text-[#000000] font-bold uppercase">*Mandatory</span>
                </div>
                <textarea
                  rows={3}
                  required
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="e.g. Director exploring celluloid memory, oral histories, and tactile audio. Documenting rituals across South Asia."
                  className="w-full bg-white border-[2px] border-black p-2.5 text-xs font-fun text-black focus:outline-none resize-none"
                />
              </div>
            </div>

            <div className="pt-4 border-t-[2px] border-black flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep('media_id')}
                className="font-mono text-xs text-black/70 hover:text-black font-bold cursor-pointer"
              >
                &larr; Back
              </button>
              <button
                type="button"
                disabled={selectedDisciplines.length === 0 || selectedMediums.length === 0 || !portfolioLink.trim() || bio.trim().length < 15}
                onClick={handleAdvanceFromPractice}
                className="py-2.5 px-5 bg-black hover:bg-[#000000] text-white font-arthouse font-bold text-xs tracking-wider uppercase flex items-center gap-2 cursor-pointer active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40"
              >
                <span>Continue to Offer &amp; Seek</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: WHAT CAN YOU OFFER & WHAT DO YOU WANT? */}
        {step === 'offer_seek' && (
          <div className="space-y-4 animate-editorial-fade">
            <div className="space-y-1">
              <h2 className="font-fun font-bold text-2xl text-black leading-tight lowercase">
                collaboration exchange
              </h2>
              <p className="font-fun italic text-xs text-black/75 leading-snug">
                Define the creative energy, tools, and partnerships you wish to exchange. Both statements are mandatory.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-arthouse text-[10px] uppercase font-bold tracking-wider text-black">
                    What Can You Offer?
                  </label>
                  <span className="font-mono text-[9px] text-[#000000] font-bold uppercase">*Mandatory (Min 10 Chars)</span>
                </div>
                <textarea
                  rows={3}
                  required
                  value={whatCanYouOffer}
                  onChange={(e) => setWhatCanYouOffer(e.target.value)}
                  placeholder="e.g. 16mm Bolex camera package, darkroom hand-printing, tape loop mastering, score composition, script consultation, color grading."
                  className="w-full bg-white border-[2px] border-black p-2.5 text-xs font-fun text-black focus:outline-none resize-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-arthouse text-[10px] uppercase font-bold tracking-wider text-black">
                    What Do You Want / What Are You Seeking?
                  </label>
                  <span className="font-mono text-[9px] text-[#000000] font-bold uppercase">*Mandatory (Min 10 Chars)</span>
                </div>
                <textarea
                  rows={3}
                  required
                  value={whatDoYouWant}
                  onChange={(e) => setWhatDoYouWant(e.target.value)}
                  placeholder="e.g. Seeking co-director for a docu-fiction project, cellist for original score, sound recordist, or exhibition curator."
                  className="w-full bg-white border-[2px] border-black p-2.5 text-xs font-fun text-black focus:outline-none resize-none"
                />
              </div>
            </div>

            <div className="pt-4 border-t-[2px] border-black flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep('practice')}
                className="font-mono text-xs text-black/70 hover:text-black font-bold cursor-pointer"
              >
                &larr; Back
              </button>
              <button
                type="button"
                disabled={whatCanYouOffer.trim().length < 10 || whatDoYouWant.trim().length < 10}
                onClick={handleAdvanceFromOfferSeek}
                className="py-2.5 px-5 bg-black hover:bg-[#000000] text-white font-arthouse font-bold text-xs tracking-wider uppercase disabled:opacity-40 flex items-center gap-2 cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
              >
                <span>Continue to Founding Covenants</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: COVENANTS */}
        {step === 'covenants' && (
          <div className="space-y-4 animate-editorial-fade">
            <div className="space-y-1">
              <h2 className="font-fun font-bold text-2xl text-black leading-tight lowercase">
                founding covenants
              </h2>
              <p className="font-fun italic text-xs text-black/75 leading-snug">
                Windervale is governed by legal respect, creative integrity, and mutual autonomy. All covenants are mandatory.
              </p>
            </div>

            <div className="space-y-2.5 pt-2 font-sans text-xs">
              <label className="flex items-start gap-2.5 p-2.5 bg-white border-[2px] border-black cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#000000]"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-arthouse font-bold text-black uppercase text-xs block">Terms of Service</span>
                    <span className="font-mono text-[9px] text-[#000000] font-bold uppercase">*Mandatory</span>
                  </div>
                  <span className="font-fun italic text-[11px] text-black/80">
                    You retain 100% intellectual property ownership of your work.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 bg-white border-[2px] border-black cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={acceptPrivacy}
                  onChange={(e) => setAcceptPrivacy(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#000000]"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-arthouse font-bold text-black uppercase text-xs block">Privacy Policy</span>
                    <span className="font-mono text-[9px] text-[#000000] font-bold uppercase">*Mandatory</span>
                  </div>
                  <span className="font-fun italic text-[11px] text-black/80">
                    Private workspaces are confidential and never sold or indexed.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 bg-white border-[2px] border-black cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={acceptGuidelines}
                  onChange={(e) => setAcceptGuidelines(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#000000]"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-arthouse font-bold text-black uppercase text-xs block">Community Guidelines</span>
                    <span className="font-mono text-[9px] text-[#000000] font-bold uppercase">*Mandatory</span>
                  </div>
                  <span className="font-fun italic text-[11px] text-black/80">
                    Credit honestly, establish split sheets early, and honour shared work.
                  </span>
                </div>
              </label>
            </div>

            <div className="pt-4 border-t-[2px] border-black flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep('offer_seek')}
                className="font-mono text-xs text-black/70 hover:text-black font-bold cursor-pointer"
              >
                &larr; Back
              </button>
              <button
                type="button"
                disabled={loading || !acceptTerms || !acceptPrivacy || !acceptGuidelines}
                onClick={handleRegisterSubmit}
                className="py-3 px-6 bg-black hover:bg-[#000000] text-white font-arthouse font-bold text-xs tracking-wider uppercase disabled:opacity-40 flex items-center gap-2 cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
              >
                <span>{loading ? 'Transmitting Monograph...' : 'Submit Admission Application \u2192'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: SIGN IN (EXISTING MEMBERS) */}
        {step === 'login' && (
          <form onSubmit={handleDirectLogin} className="space-y-4 animate-editorial-fade">
            <div className="space-y-1">
              <h2 className="font-fun font-bold text-2xl text-black leading-tight lowercase">
                member access
              </h2>
              <p className="font-fun italic text-xs text-black/75 leading-snug">
                Authenticate your creative session to access your workspaces.
              </p>
            </div>

            {/* Social Authentication */}
            <div className="pt-2 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenOAuth('google')}
                  className="w-full py-2.5 px-3 bg-white border-[2px] border-black hover:bg-[#000000] hover:text-white text-black font-arthouse font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"/>
                    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
                  </svg>
                  <span>Continue with Google</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenOAuth('apple')}
                  className="w-full py-2.5 px-3 bg-black text-white border-[2px] border-black hover:bg-[#000000] font-arthouse font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 170 170">
                    <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.07-7.64-7.85-11.83-14.34-5.96-9.14-10.4-19.34-13.32-30.59-2.92-11.25-4.39-21.73-4.39-31.43 0-14.3 3.6-26.15 10.79-35.53 7.2-9.39 16.22-14.15 27.07-14.28 5.75 0 11.75 1.57 18 4.7 6.25 3.13 10.37 4.77 12.38 4.92 1.63-.26 5.86-1.89 12.69-4.89 6.83-3 12.98-4.32 18.45-3.96 14.13.78 25.13 5.85 33.02 15.22-11.64 7.07-17.3 16.73-17 28.98.3 9.4 3.99 17.26 11.06 23.59 7.07 6.33 15.35 10.05 24.84 11.16-2.18 6.53-4.68 13.06-7.5 19.59zM119.22 31.84c0-7.72 2.76-14.93 8.28-21.64 5.53-6.7 12.39-10.47 20.59-11.3 0 .98.05 1.83.16 2.54.1 2.22-.38 4.88-1.44 7.97-1.06 3.09-2.6 6.04-4.62 8.85-4.47 6.07-10.59 9.87-18.35 11.41-.66-4.63-2.2-9.43-4.62-17.83z"/>
                  </svg>
                  <span>Continue with Apple</span>
                </button>
              </div>
              <div className="flex items-center my-3">
                <div className="flex-1 border-t-[1.5px] border-black/20"></div>
                <span className="px-2 font-mono text-[9px] uppercase tracking-wider text-black/50">
                  or sign in with password
                </span>
                <div className="flex-1 border-t-[1.5px] border-black/20"></div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="name@culturalspace.org"
                  className="w-full bg-white border-[2px] border-black px-3 py-2 text-sm text-black focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => handleOpenRecovery('email', loginEmail)}
                    className="font-mono text-[10px] font-bold uppercase text-black/70 hover:text-black underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter account password"
                  className="w-full bg-white border-[2px] border-black px-3 py-2 text-sm text-black focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-4 border-t-[2px] border-black flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep('identity')}
                className="font-mono text-xs text-black/70 hover:text-[#000000] underline font-bold cursor-pointer"
              >
                New practitioner? Apply for Admission &rarr;
              </button>
              <button
                type="submit"
                disabled={loading || !loginEmail || !loginPassword}
                className="py-3 px-6 bg-black hover:bg-[#000000] text-white font-arthouse font-bold text-xs tracking-wider uppercase disabled:opacity-40 flex items-center gap-2 cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
              >
                <span>{loading ? 'Authenticating...' : 'Sign In to Workspace \u2192'}</span>
              </button>
            </div>
          </form>
        )}

        {/* SOCIAL AUTHENTICATION MODAL */}
        {oauthModalOpen && (
          <div className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            {oauthProvider === 'google' ? (
              /* =======================================================
                 AUTHENTIC GOOGLE ACCOUNT SIGN-IN MODAL
                 ======================================================= */
              <div className="w-full max-w-[440px] bg-white rounded-[28px] border border-[#dadce0] p-7 sm:p-9 shadow-2xl relative font-sans text-left animate-editorial-fade text-[#1f1f1f]">
                {/* Header Row: Google G Logo & Close */}
                <div className="flex items-center justify-between pb-3">
                  <svg className="w-6 h-6" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"/>
                    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
                  </svg>
                  <button
                    type="button"
                    onClick={() => setOauthModalOpen(false)}
                    className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500 hover:text-black transition-colors cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Progress Bar during authentication */}
                {oauthLoading && (
                  <div className="h-1 w-full bg-blue-100 overflow-hidden rounded mb-4">
                    <div className="h-full bg-[#0b57d0] animate-pulse w-full"></div>
                  </div>
                )}

                {oauthStep === 'email' ? (
                  /* STEP 1: GOOGLE EMAIL ENTRY */
                  <form onSubmit={handleGoogleEmailNext} className="space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-2xl font-normal text-[#1f1f1f] tracking-tight">Sign in</h2>
                      <p className="text-sm text-[#444746]">to continue to Windervale</p>
                    </div>

                    <div className="pt-4 space-y-1.5">
                      <label className="block text-xs font-medium text-[#444746]">
                        Email or phone
                      </label>
                      <input
                        type="email"
                        autoFocus
                        required
                        value={oauthEmail}
                        onChange={(e) => { setOauthEmail(e.target.value); setOauthError(null); }}
                        placeholder="name@gmail.com"
                        className="w-full px-3.5 py-3 rounded-lg border border-[#747775] text-[#1f1f1f] text-base focus:border-[#0b57d0] focus:ring-1 focus:ring-[#0b57d0] outline-none transition-all placeholder-gray-400"
                      />
                      {oauthError && (
                        <p className="text-xs text-[#b3261e] pt-1 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 inline shrink-0" /> {oauthError}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenRecovery('google', oauthEmail)}
                      className="text-xs font-medium text-[#0b57d0] hover:underline block pt-1 cursor-pointer"
                    >
                      Forgot email?
                    </button>

                    <p className="text-xs text-[#444746] pt-4 leading-relaxed">
                      To continue, Google will share your name, email address, language preference, and profile picture with Windervale.
                    </p>

                    <div className="pt-6 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setOauthModalOpen(false)}
                        className="text-sm font-medium text-[#0b57d0] hover:bg-[#f8fafd] px-4 py-2 rounded-full cursor-pointer transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!oauthEmail.trim()}
                        className="bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-50 text-white font-medium text-sm rounded-full px-7 py-2.5 cursor-pointer shadow-sm transition-all"
                      >
                        Next
                      </button>
                    </div>
                  </form>
                ) : (
                  /* STEP 2: GOOGLE PASSWORD ENTRY */
                  <form onSubmit={handleOAuthFinalSubmit} className="space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-2xl font-normal text-[#1f1f1f] tracking-tight">Welcome</h2>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setOauthStep('email')}
                          className="inline-flex items-center gap-2 border border-[#dadce0] rounded-full px-3 py-1 text-xs text-[#444746] hover:bg-gray-50 transition-colors"
                        >
                          <span className="w-4 h-4 rounded-full bg-[#0b57d0] text-white flex items-center justify-center text-[9px] font-bold">
                            {oauthEmail.charAt(0).toUpperCase()}
                          </span>
                          <span className="font-medium text-xs truncate max-w-[200px]">{oauthEmail}</span>
                          <svg className="w-3 h-3 text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                          </svg>
                        </button>
                      </div>
                    </div>

                    <div className="pt-4 space-y-1.5">
                      <label className="block text-xs font-medium text-[#444746]">
                        Enter your password
                      </label>
                      <div className="relative">
                        <input
                          type={showOauthPassword ? 'text' : 'password'}
                          autoFocus
                          required
                          value={oauthPassword}
                          onChange={(e) => { setOauthPassword(e.target.value); setOauthError(null); }}
                          placeholder="Password"
                          className="w-full px-3.5 py-3 pr-10 rounded-lg border border-[#747775] text-[#1f1f1f] text-base focus:border-[#0b57d0] focus:ring-1 focus:ring-[#0b57d0] outline-none transition-all placeholder-gray-400"
                        />
                        <button
                          type="button"
                          onClick={() => setShowOauthPassword(!showOauthPassword)}
                          className="absolute right-3 top-3.5 text-gray-500 hover:text-black cursor-pointer"
                        >
                          {showOauthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {oauthError && (
                        <p className="text-xs text-[#b3261e] pt-1 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 inline shrink-0" /> {oauthError}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        id="showGooglePassword"
                        checked={showOauthPassword}
                        onChange={(e) => setShowOauthPassword(e.target.checked)}
                        className="rounded border-gray-400 text-[#0b57d0] focus:ring-[#0b57d0] cursor-pointer"
                      />
                      <label htmlFor="showGooglePassword" className="text-xs text-[#444746] cursor-pointer select-none">
                        Show password
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenRecovery('google', oauthEmail)}
                      className="text-xs font-medium text-[#0b57d0] hover:underline block pt-2 cursor-pointer"
                    >
                      Forgot password?
                    </button>

                    <div className="pt-6 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setOauthStep('email')}
                        className="text-sm font-medium text-[#0b57d0] hover:bg-[#f8fafd] px-4 py-2 rounded-full cursor-pointer transition-colors"
                      >
                        &larr; Back
                      </button>
                      <button
                        type="submit"
                        disabled={oauthLoading || !oauthPassword.trim()}
                        className="bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-50 text-white font-medium text-sm rounded-full px-7 py-2.5 cursor-pointer shadow-sm transition-all flex items-center gap-2"
                      >
                        <span>{oauthLoading ? 'Verifying...' : 'Next'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              /* =======================================================
                 AUTHENTIC APPLE ID SIGN-IN MODAL
                 ======================================================= */
              <div className="w-full max-w-[420px] bg-white rounded-2xl border border-gray-200 p-7 sm:p-9 shadow-2xl relative font-sans text-left animate-editorial-fade text-black">
                {/* Header Row: Apple Logo & Close */}
                <div className="flex items-center justify-between pb-2">
                  <div className="w-full flex justify-center pl-6">
                    <svg className="w-8 h-8 fill-current" viewBox="0 0 170 170">
                      <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.07-7.64-7.85-11.83-14.34-5.96-9.14-10.4-19.34-13.32-30.59-2.92-11.25-4.39-21.73-4.39-31.43 0-14.3 3.6-26.15 10.79-35.53 7.2-9.39 16.22-14.15 27.07-14.28 5.75 0 11.75 1.57 18 4.7 6.25 3.13 10.37 4.77 12.38 4.92 1.63-.26 5.86-1.89 12.69-4.89 6.83-3 12.98-4.32 18.45-3.96 14.13.78 25.13 5.85 33.02 15.22-11.64 7.07-17.3 16.73-17 28.98.3 9.4 3.99 17.26 11.06 23.59 7.07 6.33 15.35 10.05 24.84 11.16-2.18 6.53-4.68 13.06-7.5 19.59zM119.22 31.84c0-7.72 2.76-14.93 8.28-21.64 5.53-6.7 12.39-10.47 20.59-11.3 0 .98.05 1.83.16 2.54.1 2.22-.38 4.88-1.44 7.97-1.06 3.09-2.6 6.04-4.62 8.85-4.47 6.07-10.59 9.87-18.35 11.41-.66-4.63-2.2-9.43-4.62-17.83z"/>
                    </svg>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOauthModalOpen(false)}
                    className="p-1 text-gray-400 hover:text-black transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="text-center space-y-1 pb-4">
                  <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-black">Sign in with Apple ID</h2>
                  <p className="text-xs text-gray-500">Use your Apple ID to sign in to Windervale.</p>
                </div>

                <form onSubmit={handleOAuthFinalSubmit} className="space-y-4">
                  {/* Apple style grouped inputs */}
                  <div className="rounded-xl border border-gray-300 overflow-hidden divide-y divide-gray-200">
                    <div>
                      <input
                        type="email"
                        required
                        autoFocus
                        value={oauthEmail}
                        onChange={(e) => { setOauthEmail(e.target.value); setOauthError(null); }}
                        placeholder="Apple ID"
                        className="w-full px-3.5 py-3 text-sm text-black outline-none bg-white placeholder-gray-400"
                      />
                    </div>
                    <div className="relative">
                      <input
                        type={showOauthPassword ? 'text' : 'password'}
                        required
                        value={oauthPassword}
                        onChange={(e) => { setOauthPassword(e.target.value); setOauthError(null); }}
                        placeholder="Password"
                        className="w-full px-3.5 py-3 pr-10 text-sm text-black outline-none bg-white placeholder-gray-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOauthPassword(!showOauthPassword)}
                        className="absolute right-3 top-3 text-gray-400 hover:text-gray-600 cursor-pointer"
                      >
                        {showOauthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {oauthError && (
                    <p className="text-xs text-red-600 pt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 inline shrink-0" /> {oauthError}
                    </p>
                  )}

                  <div className="flex items-center justify-between text-xs text-gray-600 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={oauthKeepSignedIn}
                        onChange={(e) => setOauthKeepSignedIn(e.target.checked)}
                        className="rounded border-gray-300 text-black focus:ring-black cursor-pointer"
                      />
                      <span>Keep me signed in</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleOpenRecovery('apple', oauthEmail)}
                      className="text-blue-600 hover:underline cursor-pointer"
                    >
                      Forgot Apple ID or password?
                    </button>
                  </div>

                  <p className="text-[11px] text-gray-500 text-center leading-relaxed pt-2">
                    Your Apple ID information is used to enable you to sign in securely.
                  </p>

                  <div className="pt-4 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setOauthModalOpen(false)}
                      className="flex-1 py-2.5 px-4 rounded-xl border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50 cursor-pointer text-center transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={oauthLoading || !oauthEmail.trim() || !oauthPassword.trim()}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-black hover:bg-black/90 disabled:opacity-50 text-white text-sm font-medium cursor-pointer shadow text-center flex items-center justify-center gap-2 transition-colors"
                    >
                      <span>{oauthLoading ? 'Verifying...' : 'Continue'}</span>
                      {!oauthLoading && <ArrowRight className="w-4 h-4" />}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* PASSWORD & ACCOUNT RECOVERY MODAL (Email, Google, Apple) */}
        {recoveryModalOpen && (
          <div
            onClick={() => setRecoveryModalOpen(false)}
            className="fixed inset-0 z-[99999] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white border-[2.5px] border-black p-6 sm:p-7 space-y-5 text-left text-black shadow-[6px_6px_0px_#000] animate-editorial-fade"
            >
              <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-black/60 block">
                    {recoveryProvider === 'google'
                      ? 'GOOGLE / WINDERVALE RECOVERY'
                      : recoveryProvider === 'apple'
                        ? 'APPLE ID / WINDERVALE RECOVERY'
                        : 'WINDERVALE ACCOUNT RECOVERY'}
                  </span>
                  <h3 className="font-fun font-bold text-xl text-black lowercase leading-tight">
                    reset your password
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setRecoveryModalOpen(false)}
                  className="p-1 text-black/60 hover:text-black cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mode Switch Tabs */}
              <div className="grid grid-cols-2 border-[2px] border-black font-mono text-[11px] font-bold uppercase">
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryTab('request');
                    setRecoveryError(null);
                  }}
                  className={`py-2 px-2 cursor-pointer transition-colors ${
                    recoveryTab === 'request'
                      ? 'bg-black text-white'
                      : 'bg-[#fbf6f0] text-black hover:bg-black/10'
                  }`}
                >
                  1. Request Code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryTab('redeem');
                    setRecoveryError(null);
                  }}
                  className={`py-2 px-2 border-l-[2px] border-black cursor-pointer transition-colors ${
                    recoveryTab === 'redeem'
                      ? 'bg-black text-white'
                      : 'bg-[#fbf6f0] text-black hover:bg-black/10'
                  }`}
                >
                  2. Have Reset Code
                </button>
              </div>

              {recoveryError && (
                <div className="p-3 bg-[#722F37] text-white border border-black font-mono text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{recoveryError}</span>
                </div>
              )}

              {recoverySuccess && (
                <div className="p-3 bg-[#1F6E43]/10 border-[1.5px] border-[#1F6E43] text-[#1F6E43] font-mono text-xs leading-relaxed">
                  {recoverySuccess}
                </div>
              )}

              {recoveryTab === 'request' ? (
                <form onSubmit={handleRequestPasswordRecovery} className="space-y-4">
                  <p className="font-mono text-xs text-black/75 leading-relaxed">
                    Enter the email address you registered with on Windervale. Our curation desk will send you a secure one-time recovery code to reset your Windervale password.
                  </p>

                  <div>
                    <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black mb-1">
                      Registered Email Address
                    </label>
                    <input
                      type="email"
                      required
                      autoFocus
                      value={recoveryEmail}
                      onChange={(e) => {
                        setRecoveryEmail(e.target.value);
                        setRecoveryError(null);
                      }}
                      placeholder="you@domain.com"
                      className="w-full bg-[#fbf6f0] border-[2px] border-black px-3 py-2.5 text-sm text-black focus:outline-none focus:bg-white"
                    />
                  </div>

                  {recoveryProvider === 'google' && (
                    <div className="p-3 bg-[#fbf6f0] border border-black/25 font-mono text-[11px] text-black/80 space-y-1">
                      <span className="font-bold block uppercase text-[10px]">Need help with your Google account itself?</span>
                      <div className="flex flex-wrap gap-3 pt-0.5">
                        <a
                          href="https://accounts.google.com/signin/recovery"
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#0b57d0] underline font-bold"
                        >
                          Google Password Recovery &rarr;
                        </a>
                        <a
                          href="https://accounts.google.com/signin/usernamerecovery"
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#0b57d0] underline font-bold"
                        >
                          Find Google Email &rarr;
                        </a>
                      </div>
                    </div>
                  )}

                  {recoveryProvider === 'apple' && (
                    <div className="p-3 bg-[#fbf6f0] border border-black/25 font-mono text-[11px] text-black/80 space-y-1">
                      <span className="font-bold block uppercase text-[10px]">Need help with your Apple ID itself?</span>
                      <a
                        href="https://iforgot.apple.com"
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#0b57d0] underline font-bold inline-block pt-0.5"
                      >
                        Apple ID Recovery (iforgot.apple.com) &rarr;
                      </a>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/15">
                    <button
                      type="button"
                      onClick={() => setRecoveryModalOpen(false)}
                      className="px-4 py-2 border-[2px] border-black bg-white text-black font-mono text-xs font-bold uppercase hover:bg-[#fbf6f0] cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={recoveryLoading || !recoveryEmail.trim()}
                      className="px-5 py-2 border-[2px] border-black bg-black hover:bg-[#722F37] text-white font-mono text-xs font-bold uppercase cursor-pointer transition-colors disabled:opacity-50"
                    >
                      {recoveryLoading ? 'Submitting...' : 'Request Reset Code'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleCompletePasswordRecovery} className="space-y-3.5">
                  <p className="font-mono text-xs text-black/75 leading-relaxed">
                    Enter the one-time code sent by Windervale (e.g. <code className="font-bold">WV-XXXX-XXXX</code>) and choose a new password (minimum 8 characters).
                  </p>

                  <div>
                    <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black mb-1">
                      Account Email
                    </label>
                    <input
                      type="email"
                      required
                      value={recoveryEmail}
                      onChange={(e) => {
                        setRecoveryEmail(e.target.value);
                        setRecoveryError(null);
                      }}
                      placeholder="you@domain.com"
                      className="w-full bg-[#fbf6f0] border-[2px] border-black px-3 py-2 text-sm text-black focus:outline-none focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black mb-1">
                      One-Time Recovery Code
                    </label>
                    <input
                      type="text"
                      required
                      value={recoveryCode}
                      onChange={(e) => {
                        setRecoveryCode(e.target.value.toUpperCase());
                        setRecoveryError(null);
                      }}
                      placeholder="WV-XXXX-XXXX"
                      className="w-full bg-[#fbf6f0] border-[2px] border-black px-3 py-2 font-mono text-sm uppercase tracking-wider text-black focus:outline-none focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-arthouse text-[10px] font-bold uppercase tracking-wider text-black mb-1">
                      New Password (min 8 chars)
                    </label>
                    <div className="relative">
                      <input
                        type={showRecoveryPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={recoveryNewPassword}
                        onChange={(e) => {
                          setRecoveryNewPassword(e.target.value);
                          setRecoveryError(null);
                        }}
                        placeholder="Enter new password"
                        className="w-full bg-[#fbf6f0] border-[2px] border-black px-3 py-2 pr-10 text-sm text-black focus:outline-none focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRecoveryPassword(!showRecoveryPassword)}
                        className="absolute right-3 top-2.5 text-black/50 hover:text-black cursor-pointer"
                      >
                        {showRecoveryPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/15">
                    <button
                      type="button"
                      onClick={() => setRecoveryModalOpen(false)}
                      className="px-4 py-2 border-[2px] border-black bg-white text-black font-mono text-xs font-bold uppercase hover:bg-[#fbf6f0] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={recoveryLoading || !recoveryEmail.trim() || !recoveryCode.trim() || recoveryNewPassword.length < 8}
                      className="px-5 py-2 border-[2px] border-black bg-black hover:bg-[#1F6E43] text-white font-mono text-xs font-bold uppercase cursor-pointer transition-colors disabled:opacity-50"
                    >
                      {recoveryLoading ? 'Updating...' : 'Set New Password'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
