import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import type { UseFormRegisterReturn } from 'react-hook-form';

export function AuthField(props: {
  registration: UseFormRegisterReturn;
  label: string;
  type: 'text' | 'email' | 'password';
  autoComplete: string;
  error?: string;
  readOnly?: boolean;
}) {
  return (
    <Field id={props.registration.name} label={props.label} error={props.error}>
      <Input
        type={props.type}
        autoComplete={props.autoComplete}
        required
        readOnly={props.readOnly}
        {...props.registration}
      />
    </Field>
  );
}
