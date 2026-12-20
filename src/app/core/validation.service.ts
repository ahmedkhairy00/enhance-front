import { Injectable, inject, signal } from '@angular/core';
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { ApiService } from './api.service';

export interface ValidationRules {
  patterns: { email: string; phone: string; slug: string };
  lengths: { name: { min: number; max: number }; email: { max: number }; message: { max: number }; password: { min: number; max: number } };
  ranges: { budget: { min: number; max: number }; pageSize: { max: number } };
  allowed: { languages: string[]; roles: string[]; audiences: string[]; leadStatuses: string[] };
}

/** Used only until /api/meta/validation answers, so a form still works offline. The server owns the real rules. */
const FALLBACK: ValidationRules = {
  patterns: {
    email: '^[A-Za-z0-9!#$%&\'*+/=?^_`{|}~-]+(\\.[A-Za-z0-9!#$%&\'*+/=?^_`{|}~-]+)*@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$',
    phone: '^\\+?[0-9](?:[0-9\\s\\-()]{6,18})[0-9]$',
    slug: '^[a-z0-9]+(-[a-z0-9]+)*$'
  },
  lengths: { name: { min: 2, max: 120 }, email: { max: 254 }, message: { max: 4000 }, password: { min: 8, max: 128 } },
  ranges: { budget: { min: 100000, max: 500000000 }, pageSize: { max: 100 } },
  allowed: { languages: ['en', 'ar', 'es', 'de', 'fr'], roles: ['Admin', 'Manager', 'Sales', 'Editor', 'Customer'], audiences: ['users', 'leads', 'everyone', 'custom', 'role', 'vip'], leadStatuses: ['new', 'contacted', 'qualified', 'closed', 'spam'] }
};

/**
 * One rule set for both sides: patterns and limits come from the API, never from a copy here.
 * Validators are built from these, so a rule change on the server reaches the form without a frontend edit.
 */
@Injectable({ providedIn: 'root' })
export class ValidationService {
  private readonly api = inject(ApiService);
  private readonly state = signal<ValidationRules>(FALLBACK);
  private loading: Promise<void> | null = null;

  readonly rules = this.state.asReadonly();

  async load(): Promise<void> {
    if (this.loading) return this.loading;
    this.loading = (async () => {
      try {
        const fetched = await this.api.get<ValidationRules>('/api/meta/validation').toPromise();
        if (fetched?.patterns?.email) this.state.set(fetched);
      } catch {
        this.state.set(FALLBACK);
      }
    })();
    return this.loading;
  }

  pattern(name: 'email' | 'phone' | 'slug'): RegExp {
    return new RegExp(this.state().patterns[name]);
  }

  email(): ValidatorFn { return pattern(this.pattern('email'), 'email'); }
  phone(): ValidatorFn { return pattern(this.pattern('phone'), 'phone'); }
  nameLength(): ValidatorFn {
    const { min, max } = this.state().lengths.name;
    return (control: AbstractControl): ValidationErrors | null => {
      const value = String(control.value ?? '').trim();
      if (!value) return null;
      if (value.length < min) return { minlength: { requiredLength: min, actualLength: value.length } };
      if (value.length > max) return { maxlength: { requiredLength: max, actualLength: value.length } };
      return null;
    };
  }
  messageLength(): ValidatorFn {
    const max = this.state().lengths.message.max;
    return (control: AbstractControl): ValidationErrors | null => {
      const value = String(control.value ?? '');
      return value.length > max ? { maxlength: { requiredLength: max, actualLength: value.length } } : null;
    };
  }
  password(): ValidatorFn {
    const { min, max } = this.state().lengths.password;
    return (control: AbstractControl): ValidationErrors | null => {
      const value = String(control.value ?? '');
      if (!value) return null;
      if (value.length < min) return { minlength: { requiredLength: min, actualLength: value.length } };
      return value.length > max ? { maxlength: { requiredLength: max, actualLength: value.length } } : null;
    };
  }

  /** First server message for a field from a 400 body shaped { errors: { field: [..] } }. */
  serverError(error: unknown, field: string): string | null {
    const errors = (error as { error?: { errors?: Record<string, string[]> } })?.error?.errors;
    if (!errors) return null;
    const key = Object.keys(errors).find(k => k.toLowerCase() === field.toLowerCase());
    return key ? errors[key][0] ?? null : null;
  }
}

function pattern(re: RegExp, name: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    if (!value) return null;
    return re.test(value) ? null : { [name]: true };
  };
}
