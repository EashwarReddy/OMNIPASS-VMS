export type UserRole = 'visitor' | 'host' | 'admin' | 'planner' | 'security';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  createdAt: string;

  // Added for visitor registration pre-population
  firstName?: string;
  lastName?: string;
  gender?: string;
  phone?: string;
  department?: string;
  organizationName?: string;
  organizationPincode?: string;
  organizationState?: string;
  organizationDistrict?: string;
  organizationAddress?: string;
  idType?: string;
  idNumber?: string;
}

export type VisitStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'checked-in' | 'checked-out' | 'cancelled';

export interface Visit {
  id: string;
  visitorId: string;
  visitorName: string; // fallback or composite
  firstName: string;
  lastName: string;
  gender: string;
  visitorPhone: string;
  visitorEmail: string;
  organizationName: string;
  organizationPincode: string;
  organizationState: string;
  organizationDistrict: string;
  organizationAddress: string;
  idType: string;
  idNumber: string;
  visitorType: string;
  photoURL?: string; // Captured photo
  
  // Details of Meet
  employeeToMeet: string;
  department: string;
  officialEmail: string;
  officialPhone: string;
  purpose: string;
  arrivalDateTime: string;
  departureDateTime: string;
  accommodationRequired: boolean;
  conveyanceRequired: boolean;
  initialPickupDate?: string;
  initialPickupLocation?: string;
  finalDropoffDate?: string;
  finalDropoffLocation?: string;

  hostId: string; // Mapping back to employeeToMeet if possible
  hostEmail: string;
  status: VisitStatus;
  pnr: string;
  qrCode?: string;
  idProofURL?: string;
  livePhotoURL?: string;
  entryTime?: string;
  exitTime?: string;
  isSpotRegistration?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TravelPlan {
  id: string;
  visitId: string;
  type: 'pickup' | 'drop';
  details: string;
  pickupDate?: string;
  pickupLocation?: string;
  dropDate?: string;
  dropLocation?: string;
  driverName?: string;
  vehicleNo?: string;
  vehicleType?: string;
  driverContact?: string;
  bookedBy?: string;
  remarks?: string;
  status?: string;
  trackingURL?: string;
  updatedAt: any;
}

export interface AccommodationPlan {
  id: string;
  visitId: string;
  hotelName: string;
  hotelAddress?: string;
  hotelContact?: string;
  bookedBy?: string;
  remarks?: string;
  roomNumber: string;
  checkInDate: string;
  checkOutDate: string;
}

export interface Asset {
  id: string;
  visitId: string;
  description: string;
  serialNumber: string;
  type: string;
}

export interface AccessLog {
  id: string;
  visitId: string;
  type: 'check-in' | 'check-out';
  timestamp: string;
  securityUid: string;
}
