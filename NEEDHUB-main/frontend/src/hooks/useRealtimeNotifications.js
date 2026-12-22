/**
 * useRealtimeNotifications
 * Connects to the socket when the user is logged in, listens for
 * notification:new, payment:success, and admin:notification events,
 * and shows a toast. Properly cleans up on unmount.
 */
import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { getSocket, disconnectSocket } from '../utils/socket';

export default function useRealtimeNotifications(user) {
  useEffect(() => {
    if (!user) return;

    const socket = getSocket();

    const onNotification = (data) => {
      toast(data.title || data.message || 'New notification', { icon: '🔔' });
    };

    const onPaymentSuccess = (data) => {
      toast.success(`Payment of ₹${data.totalAmount} confirmed! TXN: ${data.transactionId}`);
    };

    const onPaymentFailed = () => {
      toast.error('Payment was not completed. Please try again.');
    };

    const onAdminAlert = (data) => {
      // Only shown if the socket user is an admin (server only emits to admin room)
      toast(data.message || data.title, { icon: '⚠️', duration: 6000 });
    };

    socket.on('notification:new',   onNotification);
    socket.on('payment:success',    onPaymentSuccess);
    socket.on('payment:failed',     onPaymentFailed);
    socket.on('admin:notification', onAdminAlert);

    return () => {
      socket.off('notification:new',   onNotification);
      socket.off('payment:success',    onPaymentSuccess);
      socket.off('payment:failed',     onPaymentFailed);
      socket.off('admin:notification', onAdminAlert);
    };
  }, [user]);
}
