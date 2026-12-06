import { Navigate, Routes, Route, useLocation } from "react-router-dom";
import { useEffect } from "react";
import "./App.css";
import UserLayout from "./Components/Layout/User/UserLayout.jsx";
import AdminLayout from "./Components/Layout/Admin/AdminLayout.jsx";
import OwnerLayout from "./Components/Layout/Owner/OwnerLayout.jsx";
import ProtectedRoute from "./Components/ProtectedRoute.jsx";
import { useAuth } from "./Context/Auth/AuthContext.js";
import { HOME_BY_ROLE, getRedirect } from "./Pages/Auth/authPaths.js";

import GuestHome from "./Pages/Main/GuestHome.jsx";
import Home from "./Pages/User/Home/Home.jsx";
import Stadiums from "./Pages/User/Stadiums/Stadiums.jsx";
import StadiumDetails from "./Pages/User/StadiumDetails/StadiumDetails.jsx";
import Favorites from "./Pages/User/Favorites/Favorites.jsx";
import Booking from "./Pages/User/Booking/Booking.jsx";
import BookingHistory from "./Pages/User/BookingHistory/BookingHistory.jsx";
import Contact from "./Pages/User/Contact/ContactUs.jsx";
import Profile from "./Pages/User/Profile/Profile.jsx";

import Overview from "./Pages/Admin/Overview/Overview.jsx";
import UsersOwners from "./Pages/Admin/UsersOwners/UsersOwners.jsx";
import StadiumApprovals from "./Pages/Admin/StadiumApprovals/StadiumApprovals.jsx";
import Bookings from "./Pages/Admin/Bookings/Bookings.jsx";
import AdminMessages from "./Pages/Admin/Messages/Messages.jsx";

import OwnerOverview from "./Pages/Owner/Overview/Overview.jsx";
import OwnerStadiumListings from "./Pages/Owner/StadiumListings/StadiumListings.jsx";
import OwnerStadiumEditor from "./Pages/Owner/StadiumEditor/StadiumEditor.jsx";
import OwnerAvailability from "./Pages/Owner/Availability/Availability.jsx";
import OwnerBookings from "./Pages/Owner/Bookings/Bookings.jsx";
import OwnerEarnings from "./Pages/Owner/Earnings/Earnings.jsx";

import ChooseRole from "./Pages/Auth/ChooseRole/ChooseRole.jsx";
import SignUp from "./Pages/Auth/SignUp/SignUp.jsx";
import SignIn from "./Pages/Auth/SignIn/SignIn.jsx";
import ForgotPassword from "./Pages/Auth/ForgotPassword/ForgotPassword.jsx";
import VerifyOtp from "./Pages/Auth/VerifyOtp/VerifyOtp.jsx";
import ResetPassword from "./Pages/Auth/ResetPassword/ResetPassword.jsx";

function App() {
  const { user, logoutPending, clearLogoutPending } = useAuth();
  const location = useLocation();
  const redirectTo = logoutPending ? null : getRedirect(user, location.pathname);

  useEffect(() => {
    if (
      logoutPending &&
      !user &&
      (location.pathname === "/" || location.pathname === "/home")
    ) {
      clearLogoutPending();
    }
  }, [logoutPending, user, location.pathname, clearLogoutPending]);

  if (redirectTo) {
    return <Navigate to={redirectTo} replace />;
  }

  return (
    <Routes>
      <Route path="/role" element={<ChooseRole />} />
      <Route path="/signup" element={<SignUp />} />
      <Route path="/login" element={<SignIn />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/verify-otp" element={<VerifyOtp />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route element={<UserLayout />}>

        <Route path="/" element={<GuestHome />} />
        <Route path="/home" element={<GuestHome />} />
        <Route path="/stadiums" element={<Stadiums />} />
        <Route path="/stadiums/:id" element={<StadiumDetails />} />
        <Route path="/contact_us" element={<Contact />} />

        <Route path={HOME_BY_ROLE.user} element={<ProtectedRoute allowedRoles={["user"]}><Home /></ProtectedRoute>} />
        <Route path="/favorites" element={<ProtectedRoute allowedRoles={["user"]}><Favorites /></ProtectedRoute>} />
        <Route path="/booking" element={<ProtectedRoute allowedRoles={["user"]}><Booking /></ProtectedRoute>} />
        <Route path="/bookinghistory" element={<ProtectedRoute allowedRoles={["user"]}><BookingHistory /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute allowedRoles={["user"]}><Profile /></ProtectedRoute>} />
      </Route>

      <Route path={HOME_BY_ROLE.admin} element={<ProtectedRoute allowedRoles={["admin"]}><AdminLayout /></ProtectedRoute>}>
        <Route index element={<Overview />} />
        <Route path="users" element={<UsersOwners />} />
        <Route path="approvals" element={<StadiumApprovals />} />
        <Route path="bookings" element={<Bookings />} />
        <Route path="messages" element={<AdminMessages />} />
      </Route>

      <Route path={HOME_BY_ROLE.owner} element={<ProtectedRoute allowedRoles={["owner"]}><OwnerLayout /></ProtectedRoute>}>
        <Route index element={<OwnerOverview />} />
        <Route path="stadiums" element={<OwnerStadiumListings />} />
        <Route path="stadium-editor" element={<OwnerStadiumEditor />} />
        <Route path="stadium-editor/new" element={<OwnerStadiumEditor mode="new" />} />
        <Route path="stadium-editor/:id" element={<OwnerStadiumEditor />} />
        <Route path="availability" element={<OwnerAvailability />} />
        <Route path="bookings" element={<OwnerBookings />} />
        <Route path="earnings" element={<OwnerEarnings />} />
      </Route>
    </Routes>
  );
}

export default App;