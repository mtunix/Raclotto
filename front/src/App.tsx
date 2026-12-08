import './App.css';
import './antd.css';
import {Outlet, useLocation} from "react-router";
import {Row, Col, Layout} from "antd";
import { BrandLogo } from "./shared/BrandLogo/BrandLogo";
import {useAppStore} from "./AppSlice";
import {XpNotification} from "./shared/XpNotification/XpNotification";

const {Content} = Layout;

export function App() {
    const location = useLocation();
    const removeWidthCap = useAppStore((state) => state.removeWidthCap);
    // Only show logo on login/register/session selection pages, not on session pages (where Toolbar has it)
    const showLogo = location.pathname === '/login' || location.pathname === '/register' || location.pathname === '/';

    return (
        <Layout className="app-layout">
            <Content className={`app-content ${removeWidthCap ? 'no-max-width' : ''}`}>
                {showLogo && (
                    <Row justify="center" className="app-logo">
                        <Col span={24} className="text-center">
                            <BrandLogo width={280} alt=""/>
                        </Col>
                    </Row>
                )}
                <Row justify="center">
                    <Col span={24}>
                        <Outlet/>
                    </Col>
                </Row>
                <XpNotification />
            </Content>
        </Layout>
    );
}

export default App