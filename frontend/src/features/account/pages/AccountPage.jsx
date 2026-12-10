import AccountHeader from "../components/AccountHeader";
import AccountOverview from "../components/AccountOverview";
import AccountProfile from "../components/AccountProfile";
import AccountSupport from "../components/AccountSupport";
import { TAB_LABELS } from "../accountTabs";
import { useAccount } from "./useAccount";

export default function AccountPage() {
  const {
    active, user, selectAccountTab, needsOrders, loadError, loadOrders, loading,
    orders, completedOrders, totalSpent, services, activeServicesCount, urgentRenewCount,
    zaloUrl, profileCompletion, profile, setProfile, saving, profileDirty, saveProfile,
    passwordForm, setPasswordForm, showPwd, setShowPwd, changePassword, supportOrderCode, notify,
  } = useAccount();

  return (
    <div className="page page--muted account-page acc-page">
      <div className="container account-layout account-layout--no-sidebar">
        <main className="account-main acc-main acc-clean">
          <AccountHeader user={user} active={active} selectAccountTab={selectAccountTab} />

          {needsOrders && loadError && (
            <div role="alert" className="api-warning">
              {loadError}{" "}
              <button
                type="button"
                onClick={loadOrders}
              >
                Thử lại
              </button>
            </div>
          )}
          {loading && needsOrders && (
            <div className="loading-panel">Đang tải dữ liệu tài khoản...</div>
          )}

          {!loading && !loadError && active === TAB_LABELS.overview && (
            <AccountOverview
              orders={orders}
              completedOrders={completedOrders}
              totalSpent={totalSpent}
              services={services}
              activeServicesCount={activeServicesCount}
              urgentRenewCount={urgentRenewCount}
              zaloUrl={zaloUrl}
              profileCompletion={profileCompletion}
              user={user}
              selectAccountTab={selectAccountTab}
            />
          )}

          {active === TAB_LABELS.profile && (
            <AccountProfile
              profile={profile}
              setProfile={setProfile}
              user={user}
              saving={saving}
              profileDirty={profileDirty}
              profileCompletion={profileCompletion}
              saveProfile={saveProfile}
              passwordForm={passwordForm}
              setPasswordForm={setPasswordForm}
              showPwd={showPwd}
              setShowPwd={setShowPwd}
              changePassword={changePassword}
            />
          )}

          {active === TAB_LABELS.support && (
            <AccountSupport supportOrderCode={supportOrderCode} notify={notify} />
          )}
        </main>
      </div>
    </div>
  );
}
