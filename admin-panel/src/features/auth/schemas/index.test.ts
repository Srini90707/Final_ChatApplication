import { describe, it, expect } from 'vitest'
import { loginSchema, forgotPasswordSchema, changePasswordSchema } from './index'

describe('auth schemas', () => {
  describe('loginSchema', () => {
    it('validates correct email and password', () => {
      const valid = { email: 'admin@chatapp.io', password: 'password123' }
      const result = loginSchema.safeParse(valid)
      expect(result.success).toBe(true)
    })

    it('rejects invalid email', () => {
      const invalid = { email: 'not-an-email', password: 'password123' }
      const result = loginSchema.safeParse(invalid)
      expect(result.success).toBe(false)
    })

    it('rejects short passwords', () => {
      const invalid = { email: 'admin@chatapp.io', password: '123' }
      const result = loginSchema.safeParse(invalid)
      expect(result.success).toBe(false)
    })
  })

  describe('forgotPasswordSchema', () => {
    it('validates proper email', () => {
      expect(forgotPasswordSchema.safeParse({ email: 'user@example.com' }).success).toBe(true)
      expect(forgotPasswordSchema.safeParse({ email: '' }).success).toBe(false)
    })
  })

  describe('changePasswordSchema', () => {
    it('validates matching passwords with sufficient length', () => {
      const valid = {
        currentPassword: 'oldPassword1',
        newPassword: 'newPassword8',
        confirmPassword: 'newPassword8',
      }
      expect(changePasswordSchema.safeParse(valid).success).toBe(true)
    })

    it('rejects mismatched passwords', () => {
      const mismatched = {
        currentPassword: 'oldPassword1',
        newPassword: 'newPassword8',
        confirmPassword: 'differentPassword8',
      }
      const result = changePasswordSchema.safeParse(mismatched)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0].message).toBe('New passwords do not match')
      }
    })
  })
})
