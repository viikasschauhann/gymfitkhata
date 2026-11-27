import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Save, UserPlus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { createMember, getMember, memberKeys, updateMember, type MemberInput } from '../services/members';
import type { MemberDetail } from '../types/api';
import { apiErrorCode, apiErrorFields, apiErrorMessage, apiErrorStatus } from '../utils/apiError';
import { memberLimits, phoneInputValue, toIndianMobile, validateMemberForm, type MemberFormErrors, type MemberFormValues } from '../utils/memberValidation';

const formFields = ['fullName', 'phone', 'notes'] as const;

export function MemberFormPage() {
  const { memberId } = useParams();
  const isEdit = Boolean(memberId);
  const member = useQuery({
    queryKey: memberKeys.detail(memberId ?? ''),
    queryFn: () => getMember(memberId!),
    enabled: isEdit,
  });

  if (!isEdit) return <MemberForm />;
  if (member.isPending) return <div className="state-card" aria-busy="true">Loading member…</div>;
  if (member.isError) {
    const notFound = apiErrorStatus(member.error) === 404;
    return (
      <div className="state-card" role="alert">
        <strong>{notFound ? 'Member not found' : 'Couldn’t load this member'}</strong>
        <p>{notFound ? 'This member may have been removed or the link is wrong.' : apiErrorMessage(member.error, 'Check that the API is running and try again.')}</p>
        <Link to="/members" className="action-button">Back to members</Link>
      </div>
    );
  }
  // Keyed so the form re-initialises if the trainer navigates between members.
  return <MemberForm key={member.data.id} existing={member.data} />;
}

function MemberForm({ existing }: { existing?: MemberDetail }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const initialPhone = existing ? phoneInputValue(existing.phone) : undefined;
  const [values, setValues] = useState<MemberFormValues>({
    fullName: existing?.fullName ?? '',
    phone: initialPhone ?? '',
    notes: existing?.notes ?? '',
  });
  const [errors, setErrors] = useState<MemberFormErrors>({});
  const backTo = existing ? `/members/${existing.id}` : '/members';

  const mutation = useMutation({
    mutationFn: (input: Partial<MemberInput>) => (existing ? updateMember(existing.id, input) : createMember(input as MemberInput)),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: memberKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: memberKeys.detail(saved.id) });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate(`/members/${saved.id}`, { replace: true, state: { notice: existing ? 'Member details saved.' : 'Member added.' } });
    },
    onError: (error) => {
      if (apiErrorCode(error) === 'MEMBER_CONFLICT') {
        setErrors({ phone: 'Another member already uses this mobile number.' });
        return;
      }
      // Show server-side validation next to the matching fields.
      const fields = apiErrorFields(error);
      const fieldErrors: MemberFormErrors = {};
      for (const field of formFields) if (fields[field]) fieldErrors[field] = fields[field];
      if (Object.keys(fieldErrors).length > 0) setErrors(fieldErrors);
    },
  });

  function setField(field: keyof MemberFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateMemberForm(values, initialPhone);
    setErrors(validation);
    if (Object.values(validation).some(Boolean)) {
      const firstInvalid = formFields.find((field) => validation[field]);
      if (firstInvalid) document.getElementById(`member-${firstInvalid}`)?.focus();
      return;
    }

    const fullName = values.fullName.trim();
    const notes = values.notes.trim();
    const phoneTouched = values.phone.trim() !== (initialPhone ?? '').trim();

    if (!existing) {
      mutation.mutate({ fullName, phone: toIndianMobile(values.phone)!, ...(notes ? { notes } : {}) });
      return;
    }

    // PATCH only what changed; the API rejects an empty update. An untouched phone is never re-sent, so members
    // saved before the +91 format can still have their name or notes edited.
    const changes: Partial<MemberInput> = {};
    if (fullName !== existing.fullName) changes.fullName = fullName;
    if (phoneTouched) {
      const phone = toIndianMobile(values.phone)!;
      if (phone !== existing.phone) changes.phone = phone;
    }
    if (notes !== (existing.notes ?? '')) changes.notes = notes || null;
    if (Object.keys(changes).length === 0) {
      navigate(backTo);
      return;
    }
    mutation.mutate(changes);
  }

  const showGeneralError = mutation.isError
    && apiErrorCode(mutation.error) !== 'MEMBER_CONFLICT'
    && !formFields.some((field) => apiErrorFields(mutation.error)[field]);

  return (
    <section className="member-form-page" aria-labelledby="member-form-title">
      <Link to={backTo} className="back-nav"><ArrowLeft size={18} aria-hidden="true" /> {existing ? 'Back to member' : 'Back to members'}</Link>
      <header className="section-header">
        <div>
          <h1 id="member-form-title">{existing ? 'Edit member' : 'Add member'}</h1>
          <p>{existing ? 'Update contact details and notes.' : 'Add the member first, then choose a plan and record the joining payment on their profile.'}</p>
        </div>
      </header>

      <form className="form-card" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="member-fullName">Full name</label>
          <input
            id="member-fullName"
            autoComplete="off"
            autoCapitalize="words"
            value={values.fullName}
            maxLength={memberLimits.fullName}
            onChange={(event) => setField('fullName', event.target.value)}
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={errors.fullName ? 'member-fullName-error' : undefined}
            required
          />
          {errors.fullName && <p className="field-error" id="member-fullName-error">{errors.fullName}</p>}
        </div>

        <div className="form-field">
          <label htmlFor="member-phone">Mobile number</label>
          <div className="phone-input">
            <span className="phone-prefix" aria-hidden="true">+91</span>
            <input
              id="member-phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="99225 45467"
              value={values.phone}
              maxLength={20}
              onChange={(event) => setField('phone', event.target.value)}
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={errors.phone ? 'member-phone-error member-phone-hint' : 'member-phone-hint'}
              required
            />
          </div>
          <p className="field-hint" id="member-phone-hint">10-digit Indian mobile number, saved as +91-XXXXXXXXXX. Each member needs a unique number.</p>
          {errors.phone && <p className="field-error" id="member-phone-error">{errors.phone}</p>}
        </div>

        <div className="form-field">
          <label htmlFor="member-notes">Notes <span className="optional">(optional)</span></label>
          <textarea
            id="member-notes"
            rows={4}
            value={values.notes}
            maxLength={memberLimits.notes}
            onChange={(event) => setField('notes', event.target.value)}
            aria-invalid={Boolean(errors.notes)}
            aria-describedby={errors.notes ? 'member-notes-error' : undefined}
          />
          {errors.notes && <p className="field-error" id="member-notes-error">{errors.notes}</p>}
        </div>

        {showGeneralError && <p className="form-error" role="alert">{apiErrorMessage(mutation.error, 'Could not save this member. Please try again.')}</p>}

        <div className="form-actions">
          <Link to={backTo} className="action-button">Cancel</Link>
          <button type="submit" className="action-button primary" disabled={mutation.isPending}>
            {existing ? <Save size={18} aria-hidden="true" /> : <UserPlus size={18} aria-hidden="true" />}
            {mutation.isPending ? 'Saving…' : existing ? 'Save changes' : 'Add member'}
          </button>
        </div>
      </form>
    </section>
  );
}
