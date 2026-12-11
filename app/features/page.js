import Link from 'next/link';
import AcademicManagementMarketing from '../academic-management-marketing';
import AttendanceOperations from '../attendance-operations';
import FinancialManagement from '../financial-management';
import ParentEngagement from '../parent-engagement';
import StudentManagementAdmissions from '../student-management-admissions';
import TeacherStaffHR from '../teacher-staff-hr';
import CareerGuidance from '../career-guidance';
import ReportsAnalytics from '../reports-analytics';
import AdministrationSecurityAccess from '../administration-security-access';
import EasySetupDataMigration from '../easy-setup-data-migration';
import FinalConversionCta from '../final-conversion-cta';
import SiteFooter from '../site-footer';
import SiteHeader from '../site-header';

export const metadata = {
  title: 'Features | Clicks Smart Schools',
  description: 'Explore Clicks Smart Schools academic management features.',
};

export default function FeaturesPage() {
  return (
    <div className="site-shell site-shell--features">
      <SiteHeader activeItem="Features" />
      <main>
        <section className="css-features-page-banner" aria-labelledby="features-page-title">
          <p>FEATURES</p>
          <h1 id="features-page-title">Features</h1>
          <nav aria-label="Breadcrumb"><Link href="/">Home</Link><b aria-hidden="true">→</b><strong>Features</strong></nav>
        </section>
        <AcademicManagementMarketing />
        <StudentManagementAdmissions />
        <AttendanceOperations />
        <FinancialManagement />
        <ParentEngagement />
        <TeacherStaffHR />
        <CareerGuidance />
        <ReportsAnalytics />
        <AdministrationSecurityAccess />
        <EasySetupDataMigration />
        <FinalConversionCta />
      </main>
      <SiteFooter />
    </div>
  );
}
