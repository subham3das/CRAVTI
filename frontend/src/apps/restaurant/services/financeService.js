import api from '../../../shared/services/api';

export const fetchRestaurantFinanceOverviewApi = () =>
  api.get('/finance/overview').then((res) => res.data);

export const fetchRestaurantInvoicesApi = () =>
  api.get('/finance/invoices').then((res) => res.data);

export const fetchRestaurantTransactionsApi = (params = {}) =>
  api.get('/finance/transactions', { params }).then((res) => res.data);

