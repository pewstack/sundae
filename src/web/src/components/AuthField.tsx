import { Field } from '@sundae/ui-web/components/field';
import { Input } from '@sundae/ui-web/components/input';
import type { UseFormRegisterReturn } from 'react-hook-form';

export function AuthField(props: {
  registration: UseFormRegisterReturn;
  label: string;
  type: 'text' | 'email' | 'password';
  autoComplete: string;
  error?: string;
}) {
  return (
    <Field id={props.registration.name} label={props.label} error={props.error}>
      <Input type={props.type} autoComplete={props.autoComplete} required {...props.registration} />
    </Field>
  );
}
