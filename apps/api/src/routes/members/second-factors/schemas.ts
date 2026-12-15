import { z } from 'zod'

export const MemberSecondFactors = z.object({
  memberId: z.string(),
  twoFactor: z.boolean(),
  passkey: z.boolean(),
})

export const MemberSecondFactorsList = z.object({
  items: z.array(MemberSecondFactors),
})

export type MemberSecondFactorsList = z.output<typeof MemberSecondFactorsList>

export const listSecondFactorsSchema = {
  response: { 200: MemberSecondFactorsList },
}
