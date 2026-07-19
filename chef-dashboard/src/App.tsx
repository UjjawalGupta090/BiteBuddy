import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import KitchenDisplay from './pages/KitchenDisplay';
import LoginPage from './pages/LoginPage';
import { useAuthStore } from './store/authStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      refetchInterval: 5000, // Refetch every 5 seconds
      staleTime: 0,
    },
  },
});

function App() {
  const { isAuthenticated, user } = useAuthStore();
  const isChef = user?.role?.toLowerCase() === 'chef';

  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-gray-100">
        {isAuthenticated && isChef ? <KitchenDisplay /> : <LoginPage />}
      </div>
    </QueryClientProvider>
  );
}

export default App;

 
