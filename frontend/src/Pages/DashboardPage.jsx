import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { patientApi } from '../services/api';
import { RiskBadge, TrendBadge, ClinicalDisclaimer, SimulatedDataBadge, isSimulatedPatient } from '../Components/ClinicalBadges';
import { Search, UserPlus, Filter, ChevronRight, Activity, LogOut, Clock, Calendar } from 'lucide-react';

export const DashboardPage = () => {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [trendFilter, setTrendFilter] = useState('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newPatient, setNewPatient] = useState({
    name: '',
    age: '',
    sex: 'male',
    contact: '',
    allergies: '',
    medical_history: '',
  });

  const navigate = useNavigate();
  const doctor = JSON.parse(localStorage.getItem('dermacare_doctor') || '{}');

  const fetchPatients = async () => {
    try {
      setLoading(true);
      const res = await patientApi.getAll(search);
      setPatients(res.data);
    } catch (err) {
      console.error('Failed to load patients:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, [search]);

  const handleLogout = () => {
    localStorage.removeItem('dermacare_token');
    localStorage.removeItem('dermacare_doctor');
    navigate('/login');
  };

  const handleCreatePatient = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...newPatient,
        age: parseInt(newPatient.age, 10),
        allergies: newPatient.allergies ? newPatient.allergies.split(',').map((s) => s.trim()) : [],
      };
      await patientApi.create(payload);
      setShowAddModal(false);
      setNewPatient({ name: '', age: '', sex: 'male', contact: '', allergies: '', medical_history: '' });
      fetchPatients();
    } catch (err) {
      alert(err.response?.data?.message || 'Error creating patient record');
    }
  };

  const filteredPatients = patients.filter((p) => {
    const risk = p.latestVisit?.risk_level || 'None';
    if (riskFilter !== 'ALL' && risk !== riskFilter) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Clinician Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 bg-brand-600 rounded-lg flex items-center justify-center text-white">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <span className="text-lg font-bold text-slate-900 tracking-tight">DermaCare AI</span>
          
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <div className="text-right hidden sm:block">
              <p className="text-xl font-bold text-slate-800">{doctor.name }</p>
              <p className="text-[11px] text-slate-500">{doctor.specialization}</p>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
              title="Sign Out"
            >
              <LogOut className="w-6 h-6" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
     

        {/* Dashboard Actions Bar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patients by name, ID or medical history..."
              className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center space-x-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                className="text-xs font-medium border border-slate-200 rounded-lg px-2.5 py-2 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="ALL">All Risk Levels</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center space-x-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm transition"
            >
              <UserPlus className="w-4 h-4" />
              <span>Enroll New Patient</span>
            </button>
          </div>
        </div>

        {/* Patient Longitudinal Registry Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Active Patient Longitudinal Registry ({filteredPatients.length})
            </h2>
            <span className="text-xs text-slate-400">Sorted by recent clinical evaluation</span>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading clinical patient records...</div>
          ) : filteredPatients.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">No matching patient records found.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredPatients.map((patient) => (
                <div
                  key={patient._id}
                  onClick={() => navigate(`/patient/${patient._id}`)}
                  className="p-4 hover:bg-slate-50/80 cursor-pointer transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start space-x-3">
                    <div className="w-10 h-10 rounded-full bg-brand-100 text-brand-700 font-bold flex items-center justify-center text-xs flex-shrink-0">
                      {patient.name.split(' ').map((n) => n[0]).join('')}
                    </div>
                    <div>
                      <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                        <h3 className="text-sm font-bold text-slate-800">{patient.name}</h3>
                        <span className="text-xs text-slate-400">({patient.age}y, {patient.sex})</span>
                        {isSimulatedPatient(patient) && <SimulatedDataBadge />}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        History: {patient.medical_history || 'No significant prior history'}
                      </p>
                      <div className="flex items-center space-x-3 mt-1.5 text-[11px] text-slate-400">
                        <span className="flex items-center space-x-1">
                          <Clock className="w-3 h-3" />
                          <span>{patient.visitCount} Consultations Recorded</span>
                        </span>
                        {patient.allergies?.length > 0 && (
                          <span className="text-risk-high font-medium">
                            Allergies: {patient.allergies.join(', ')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-4 self-end sm:self-center">
                    <div className="text-right">
                      <div className="flex items-center space-x-2 justify-end">
                        <RiskBadge level={patient.latestVisit?.risk_level} />
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Last eval: {patient.latestVisit ? new Date(patient.latestVisit.date).toLocaleDateString() : 'Pending'}
                      </p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-300" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Enroll Patient Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200">
            <h3 className="text-sm font-bold text-slate-800 mb-3">Enroll New Patient Record</h3>
            <form onSubmit={handleCreatePatient} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newPatient.name}
                  onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  placeholder="e.g. Robert Hansen"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Age</label>
                  <input
                    type="number"
                    required
                    value={newPatient.age}
                    onChange={(e) => setNewPatient({ ...newPatient, age: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                    placeholder="45"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Biological Sex</label>
                  <select
                    value={newPatient.sex}
                    onChange={(e) => setNewPatient({ ...newPatient, sex: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
                <input
                  type="text"
                  required
                  value={newPatient.contact}
                  onChange={(e) => setNewPatient({ ...newPatient, contact: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  placeholder="+1-555-0199"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Drug Allergies (comma separated)</label>
                <input
                  type="text"
                  value={newPatient.allergies}
                  onChange={(e) => setNewPatient({ ...newPatient, allergies: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  placeholder="Penicillin, Sulfa, Aspirin"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Medical / Cutaneous History</label>
                <textarea
                  rows="2"
                  value={newPatient.medical_history}
                  onChange={(e) => setNewPatient({ ...newPatient, medical_history: e.target.value })}
                  className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  placeholder="Dysplastic nevi, heavy cumulative UV exposure..."
                />
              </div>
              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg"
                >
                  Save Patient Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
