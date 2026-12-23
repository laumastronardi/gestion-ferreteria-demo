import { useState } from 'react';
import { 
  createTransaction, 
  getTransactionsByDate, 
  getTransactionsByDay,
  getTransactionsByMonth,
  updateTransaction, 
  deleteTransaction,
  getMonthlySummary,
  getAllMonthlySummaries,
  recalculateMonthlySummary,
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
  CARD_TYPES,
  CARD_METHODS
} from '../services/dailyTransactionsApi';

export const useDailyTransactions = () => {
  const [transactions, setTransactions] = useState([]);
  const [monthlySummary, setMonthlySummary] = useState(null);
  const [monthlySummaries, setMonthlySummaries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadTransactions = async (startDate = null, endDate = null) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await getTransactionsByDate(startDate, endDate);
      if (result.error) {
        throw new Error(result.error);
      }
      setTransactions(result.data || []);
    } catch (err) {
      console.error('Error loading transactions:', err);
      setError(err.message);
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  };

  const loadDailyTransactions = async (date) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await getTransactionsByDay(date);
      if (result.error) {
        throw new Error(result.error);
      }
      setTransactions(result.data || []);
    } catch (err) {
      console.error('Error loading daily transactions:', err);
      setError(err.message);
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  };

  const loadMonthlyTransactions = async (month, year) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await getTransactionsByMonth(month, year);
      if (result.error) {
        throw new Error(result.error);
      }
      setTransactions(result.data || []);
    } catch (err) {
      console.error('Error loading monthly transactions:', err);
      setError(err.message);
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  };

  const loadMonthlySummary = async (month, year) => {
    setError(null);
    
    try {
      const result = await getMonthlySummary(month, year);
      setMonthlySummary(result.data);
    } catch (err) {
      console.error('Error loading monthly summary:', err);
      setMonthlySummary(null);
    }
  };

  const loadAllMonthlySummaries = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await getAllMonthlySummaries();
      if (result.error) {
        throw new Error(result.error);
      }
      setMonthlySummaries(result.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const addTransaction = async (transactionData) => {
    setLoading(true);
    setError(null);

    try {
      const result = await createTransaction(transactionData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setTransactions(prev => [result.data, ...prev]);
      return { success: true, data: result.data };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const editTransaction = async (id, transactionData) => {
    setLoading(true);
    setError(null);

    try {
      const result = await updateTransaction(id, transactionData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setTransactions(prev => 
        prev.map(transaction => 
          transaction.id === id ? result.data : transaction
        )
      );
      return { success: true, data: result.data };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const removeTransaction = async (id) => {
    setLoading(true);
    setError(null);

    try {
      const result = await deleteTransaction(id);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setTransactions(prev => prev.filter(transaction => transaction.id !== id));
      return { success: true };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const refreshMonthlySummary = async (month, year) => {
    setLoading(true);
    setError(null);

    try {
      const result = await recalculateMonthlySummary(month, year);
      if (result.error) {
        throw new Error(result.error);
      }
      return { success: true };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const getTransactionTotals = () => {
    const totals = transactions.reduce((acc, transaction) => {
      if (transaction.type === 'income') {
        acc.totalIncome += transaction.amount;
      } else {
        acc.totalExpenses += transaction.amount;
      }
      return acc;
    }, { totalIncome: 0, totalExpenses: 0 });

    return {
      ...totals,
      netResult: totals.totalIncome - totals.totalExpenses
    };
  };

  const filterTransactions = (criteria) => {
    return transactions.filter(transaction => {
      return Object.keys(criteria).every(key => {
        if (!criteria[key]) return true;
        return transaction[key] === criteria[key];
      });
    });
  };

  const clearError = () => {
    setError(null);
  };

  return {
    transactions,
    monthlySummary,
    monthlySummaries,
    loading,
    error,
    loadTransactions,
    loadDailyTransactions,
    loadMonthlyTransactions,
    loadMonthlySummary,
    loadAllMonthlySummaries,
    addTransaction,
    editTransaction,
    removeTransaction,
    refreshMonthlySummary,
    getTransactionTotals,
    filterTransactions,
    clearError,
    INCOME_CATEGORIES,
    EXPENSE_CATEGORIES,
    CARD_TYPES,
    CARD_METHODS
  };
};
