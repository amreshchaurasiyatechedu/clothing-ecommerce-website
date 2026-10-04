import { lookupIndianPincode } from '../delivery/indianPincode.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export const checkDeliveryPincode = asyncHandler(async (request, response) => {
  const result = await lookupIndianPincode(request.params.pincode)
  response.json({ data: result })
})